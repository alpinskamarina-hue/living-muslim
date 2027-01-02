// «Поиск каждый день» (mockup approved 02.01.2027, /mnt/project-files/jobs/auto/): the switch, the week, and the message of the morning
// with the companies near the person whose own sites name a vacancy. The letters themselves: Letter in JobAgent.tsx, one after another.
import { useEffect, useState } from 'react';
import { LANG, _t, _tj } from '../i18n';
import { CAT, type Job } from '../jobsRules';
import { readJobs } from '../jobs';
import { failText } from '../jobs';
import { doneIds, setDone, type Ja } from '../jobAgent';
import { nearWish, setNear, useNear, waiting, type Near } from '../jobsRound';
import type { JMsg } from '../jobsChat';
import { track } from '../usage';
import { Chips } from './JobBits';
import { L } from './JobCard';

const sites = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? _tj("{0} компанию", n) : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? _tj("{0} компании", n) : _tj("{0} компаний", n));
const letters = (n: number) => (n === 1 ? _t("Посмотреть письмо") : n < 5 ? _tj("Посмотреть {0} письма", n) : _tj("Посмотреть {0} писем", n));
const title = (j: Job) => (LANG === 'en' && j.l === 'en' ? j.t : j.tr || j.t);
const Gm = () => <span translate="no">Google Maps</span>;

/** One company that looks for people: the name, the vacancy and the distance; its own page opens in the browser. */
function Firm({ j, mark }: { j: Job; mark?: [string, string] }) {
  return <a href={j.u} target="_blank" rel="noopener nofollow"><span><b>{j.c}</b><small>{[title(j), ...(j.more ?? [])].join(', ')}</small>{j.km ? <small>{_tj("{0} км", j.km)} · {_t("Открыть вакансию ↗")}</small> : null}</span>{mark && <i className={`jb-gd ${mark[0]}`}>{mark[1]}</i>}</a>;
}

/** The message «near» of the chat. */
export function NearMsg({ x, ja, she, read, redraw }: { x: JMsg; ja: Ja | null; she: boolean; read: (rows: Job[], msg: number) => void; redraw: () => void }) {
  const rows = x.b.rows, m = readJobs(), sent = ja?.apps.map((y) => y.jid) ?? [], wait = waiting(rows, sent, m.gone), calls = rows.filter((j) => !j.to), mail = rows.filter((j) => j.to);
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false), near = useNear(), km = x.b.km ?? 25, wide = Math.min(50, km * 2);
  const mark = (j: Job): [string, string] => (sent.includes(j.id) ? ['', _t("Отправлено")] : m.gone.includes(j.id) ? ['wk', _t("Пропущена")] : ['', _t("Ищет людей")]);
  const looked = she ? _tj("Я посмотрела рядом с тобой {0}.", sites(x.b.n)) : _tj("Я посмотрел рядом с тобой {0}.", sites(x.b.n));
  if (!rows.length) {
    const can = Boolean(near?.near) && near!.near!.km === km && wide > km && !doneIds().includes(x.id);
    return (
      <>
        <p>{looked} {_t("Твоих вакансий на их сайтах пока нет. Я смотрю дальше и напишу, когда появятся.")}</p>
        {can && <><p>{_tj("Поискать дальше, до {0} км?", wide)}</p><div className="jc-two"><button type="button" className="jb-green" disabled={busy} onClick={async () => { setBusy(true); const ok = await setNear({ ...near!.near!, km: wide }); setBusy(false); if (ok) { setDone(x.id); redraw(); } else setErr(true); }}>{_tj("Да, до {0} км", wide)}</button><button type="button" className="tb-wh" onClick={() => { setDone(x.id); redraw(); }}>{_t("Не нужно")}</button></div></>}
        {err && <p role="alert">{failText('net')}</p>}
      </>
    );
  }
  return (
    <>
      <p>{_t("Ассаляму алейкум!")} {looked} {rows.length === 1 ? _t("Одна ищет людей твоей профессии.") : _tj("Ищут людей твоей профессии: {0}.", rows.length)}</p>
      {mail.length > 0 && <div className="jc-box ja-firms">{mail.map((j) => <Firm key={j.id} j={j} mark={mark(j)} />)}</div>}
      {ja && wait.length > 0 && <><p>{_t("Я напишу каждой письмо. Прочитай и отправь по одному.")}</p><button type="button" className="jb-green" onClick={() => read(wait, x.id)}>{letters(wait.length)}</button></>}
      {calls.length > 0 && <><p>{mail.length ? _t("У этих почты на сайте нет, лучше позвонить или зайти:") : _t("Почты на сайте нет, лучше позвонить или зайти:")}</p>{calls.map((j) => <div key={j.id} className="jc-box ja-firms"><Firm j={j} />{j.tel && <a className="tb-wh" href={`tel:${j.tel}`} onClick={() => track('jobs', 'round-call')}>{_tj("Позвонить: {0}", j.tel)}</a>}</div>)}</>}
      <p className="jc-last">{_t("Вакансии с сайтов самих компаний. Кто рядом, подсказал")} <Gm />.</p>
    </>
  );
}

/** «Поиск каждый день»: switching on, then the week and the switch. */
export function NearPage({ ja, she, form, close }: { ja: Ja; she: boolean; form: () => void; close: () => void }) {
  const x = useNear(1), [a] = useState(() => readJobs().a), [km, setKm] = useState(() => Math.min(50, (a?.km ?? 25) || 50));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(false), [all, setAll] = useState(false);
  const on = Boolean(x?.near);
  useEffect(() => { if (x?.near) setKm(x.near.km); }, [x?.near?.km]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = async (v: Parameters<typeof setNear>[0]) => { setBusy(true); setErr(false); const ok = await setNear(v); setBusy(false); if (!ok) setErr(true); return ok; };
  const wish = nearWish(a, km), cats = a?.cats.map((c) => (CAT[c] ? L(CAT[c].n) : '')).filter(Boolean).join(', ');
  const far = <><div className="tb-lbl">{_t("Как далеко искать")}</div><Chips label={_t("Как далеко искать")} l={[10, 25, 50].map((n) => [String(n), _tj("{0} км", n)])} on={(k) => Number(k) === km} tap={(k) => { const v = Number(k); setKm(v); if (on) void set({ ...x!.near!, km: v }); }} /></>;
  const who = (
    <div className="tb-card ja-wish">
      <p><span><small>{_t("Кем")}</small><b>{cats || _t("Не выбрано")}</b></span><button type="button" className="link-btn" onClick={form}>{_t("Изменить")}</button></p>
      <p><span><small>{_t("Где")}</small><b>{a?.city?.name || _t("Город не выбран")}</b></span><button type="button" className="link-btn" onClick={form}>{a?.city ? _t("Изменить") : _t("Выбрать город")}</button></p>
      <p><span><small>{_t("Когда присылать")}</small><b>{_t("Утром, в 8:30")}</b></span></p>
    </div>
  );
  const fail = err && <p className="jb-note" role="alert">{failText('net')}</p>;
  if (x === undefined) return <p className="jb-wait" role="status">{_t("Открываю…")}</p>;
  if (!on) {
    return (
      <>
        <p className="jb-under">{she ? _t("Марьям сама каждую ночь открывает сайты компаний рядом с тобой и утром пишет, кто ищет людей твоей профессии.") : _t("Юсуф сам каждую ночь открывает сайты компаний рядом с тобой и утром пишет, кто ищет людей твоей профессии.")}</p>
        {who}{far}
        <div className="jb-ver"><b>{_t("Каждое письмо сначала видишь ты")}</b><p>{_t("Без твоего «да» не уйдёт ни одно. В одну компанию пишем один раз.")}</p></div>
        <button type="button" className="tb-gold" disabled={busy || !wish} onClick={async () => { if (await set(wish)) track('jobs', 'round-on'); }}>{busy ? _t("Сохраняю…") : _t("Искать каждый день")}</button>
        {fail}
        <p className="tb-tiny">{_t("Для этого на сервере будут профессии, город и расстояние. Выключишь, и они сотрутся.")} <a href="/privacy#jobs-sites" target="_blank" rel="noopener">{_t("Подробнее")}</a></p>
      </>
    );
  }
  const n = x as Near, found = all ? n.found : n.found.slice(0, 5), st = (j: Job): [string, string] => { const y = ja.apps.find((z) => z.jid === j.id); return !y ? (readJobs().gone.includes(j.id) ? ['wk', _t("Пропущена")] : ['', _t("Ищет людей")]) : { talk: ['', _t("Зовут")], wait: ['wk', _t("Ждём")], no: ['no', _t("Отказ")], yes: ['', _t("Берут")] }[y.st] as [string, string]; };
  return (
    <>
      {n.first && <div className="jb-ver" role="status"><b>{she ? _t("Марьям уже начала") : _t("Юсуф уже начал")}</b><p>{_t("Первый обход займёт около получаса, результат придёт в чат. Дальше каждое утро, когда есть новое.")}</p></div>}
      <div className="tb-card ja-week"><b>{_t("За эту неделю")}</b>{([[_t("Посмотрено сайтов"), n.seen], [_t("Ищут людей твоей профессии"), n.seek], [_t("Отправлено откликов"), n.sent], [_t("Ответили"), n.got]] as [string, number][]).map(([k, v]) => <p key={k}><span>{k}</span><b>{v}</b></p>)}</div>
      {found.length > 0 && <><div className="tb-lbl">{_t("Ищут людей рядом")}</div><div className="tb-card ja-firms">{found.map((j) => <Firm key={j.id} j={j} mark={st(j)} />)}</div>{n.found.length > 5 && !all && <button type="button" className="tb-wh" onClick={() => setAll(true)}>{_tj("Все компании: {0}", n.found.length)}</button>}</>}
      {who}{far}
      <div className="tb-card jb-morn"><div><b>{_t("Компании рядом")}</b><small>{she ? _t("Выключи, если уже нашла работу") : _t("Выключи, если уже нашёл работу")}</small></div><button type="button" role="switch" className="jb-sw" aria-checked aria-label={_t("Компании рядом")} disabled={busy} onClick={() => { track('jobs', 'round-off'); void set(null); }}><i /></button></div>
      {fail}
      <div className="jb-ask"><span><b>{_t("В одну компанию пишем один раз")}</b><small>{_t("И только тем, кто сам ищет людей. За ночь смотрим до 15 сайтов, один сайт не чаще раза в месяц.")}</small></span></div>
      <button type="button" className="tb-wh" onClick={close}>{_t("В чат «Работа»")}</button>
      <p className="tb-tiny">{_t("Вакансии с сайтов самих компаний. Кто рядом, подсказал")} <Gm />. {_t("Храним не дольше 30 дней.")}</p>
    </>
  );
}
