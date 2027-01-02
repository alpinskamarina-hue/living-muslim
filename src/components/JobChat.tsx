// The chat «Работа» among the personal chats: its row in «Чаты» and the chat itself (src/jobsChat.ts).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { AppState } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { CAT, fitOf, type Job } from '../jobsRules';
import { help, readJobs, saveJobs, saveJobsPush } from '../jobs';
import { doneIds, forgetAgent, qsOf, said, saveQs, setDone, useAgent, useInbox, agentReady, type Ja } from '../jobAgent';
import { isSister } from '../sisters';
import { NearMsg } from './JobRound';
import { useNear } from '../jobsRound';
import { AgentOver, HelperFace, TalkTime, adOf, seeks, type AV } from './JobAgent';
import { openJobs, seenJobChat, useJobChat, type JChat, type JMsg } from '../jobsChat';
import { dropJobChat, setJobChat, stopJobChat } from '../jobsChatSet';
import { syncPush } from '../push';
import { track } from '../usage';
import { JobTags, nameOf, pay, placeOf } from './JobCard';
import { SvcIcon } from './SvcIcon';
import { KzLine, kzFree } from './JobExchanges';

const i = LANG === 'en' ? 1 : 0;
const head = (b: JMsg['b']) => (b.k === 'first' ? _t("Вот что подходит уже сейчас:") : b.n % 10 === 1 && b.n % 100 !== 11 ? _tj("Сегодня {0} свежая вакансия для тебя.", b.n) : b.n % 10 > 1 && b.n % 10 < 5 && (b.n % 100 < 12 || b.n % 100 > 14) ? _tj("Сегодня {0} свежие вакансии для тебя.", b.n) : _tj("Сегодня {0} свежих вакансий для тебя.", b.n));
const time = (at: string) => new Date(at).toLocaleTimeString(LANG === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' });
const day = (at: string) => { const d = new Date(at), n = new Date(), y = new Date(); y.setDate(n.getDate() - 1); return d.toDateString() === n.toDateString() ? _t("Сегодня") : d.toDateString() === y.toDateString() ? _t("Вчера") : d.toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }); };

export function JobRow({ c, when, onOpen }: { c: JChat; when: (iso: string) => string; onOpen: () => void }) {
  const m = c.msgs[c.msgs.length - 1], cats = m ? [...new Set(m.b.rows.map((j) => nameOf(j)[0]))].join(', ') : '';
  return (
    <button type="button" className="wa-row jc-row" onClick={onOpen}>
      <span className="wa-av jc-av"><SvcIcon k="jobs" size={52} /></span>
      <span className="wa-rt">
        <span className="wa-l1"><b>{_t("Работа")}</b>{m && <time className={c.unread ? 'new' : ''}>{when(m.at)}</time>}</span>
        <span className="wa-l2"><span>{!m ? _t("Здесь появятся вакансии для тебя") : m.b.k !== 'first' && m.b.k !== 'day' ? said(m.b, cats) : `${m.b.k === 'first' ? _t("Вакансии для тебя") : _tj("Свежих вакансий: {0}", m.b.n)}: ${cats}`}</span>{c.unread > 0 && <em>{c.unread}</em>}</span>
      </span>
    </button>
  );
}

/** What may be asked at the interview: made once, kept on the phone. */
function Prep({ app, j, id, redraw }: { app: number; j: Job; id: number; redraw: () => void }) {
  const [q, setQ] = useState(() => qsOf(app)), [off, setOff] = useState(false);
  useEffect(() => {
    if (q) return undefined;
    let gone = false;
    const m = readJobs();
    void help('prep', { ad: { id: j.id, t: j.t, c: j.c, x: j.x }, me: [m.me, m.cv].filter(Boolean).join('\n'), langs: m.a?.langs }).then((r) => { const l = typeof r === 'object' ? r.q.slice(0, 3).map((x) => x.tr || x.q) : []; if (l.length) saveQs(app, l); if (!gone) { if (l.length) setQ(l); else setOff(true); } });
    return () => { gone = true; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="jc-msg">
      <p>{_t("Давай подготовимся?")}</p>
      {!off && <div className="jc-box"><b>{_t("Что могут спросить")}</b>{q ? <ol>{q.map((x) => <li key={x}>{x}</li>)}</ol> : <small role="status">{_t("Готовлю вопросы…")}</small>}</div>}
      <div className="jc-two"><button type="button" className="jb-green" onClick={() => openJobs({ v: 'prep', ad: adOf(j) })}>{_t("Потренироваться")}</button><button type="button" className="tb-wh" onClick={() => { setDone(-id); redraw(); }}>{_t("Позже")}</button></div>
      <p className="jc-last">{_t("Напомню накануне вечером и за час до разговора, ин ша Аллах.")}</p>
    </div>
  );
}

export function JobChat({ state, onBack }: { state: AppState; onBack: () => void }) {
  const c = useJobChat(true), ja = useAgent(c?.msgs[c.msgs.length - 1]?.id ?? 0), inbox = useInbox(), she = isSister(state), near = useNear(ja ? 1 : 0);
  const [over, setOver] = useState<AV | null>(null), [, redraw] = useState(0), [can, setCan] = useState(false);
  useEffect(() => { void agentReady().then(setCan); }, []);
  const [menu, setMenu] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const last = c?.msgs[c.msgs.length - 1]?.id ?? 0, news = c?.msgs.filter((x) => x.b.k === 'first' || x.b.k === 'day').pop()?.id;
  const m = readJobs(), a = m.a, own = Boolean(m.jc && (!m.jc.prof || !a?.cats.length)); // the digests of «Работа по миру», without a form
  useEffect(() => { track('jobs', 'chat'); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); void seenJobChat(); }, [last]);
  const push = (changed: boolean) => { const r = state.settings.reminders; if (changed && r?.on) void syncPush(state.settings, r); };
  const act = async (f: () => Promise<boolean | null>, then?: () => void) => { setBusy(true); setErr(false); const r = await f(); setBusy(false); if (r === null) setErr(true); else { push(r); then?.(); } };
  const again = async () => { const y = { ...readJobs(), morning: true, chat: true }; if (!(await setJobChat(true, y))) return null; saveJobs(y); return saveJobsPush(y); };
  const drop = () => { setMenu(false); if (confirm(_t("Удалить чат «Работа»? Сообщения пропадут, новые приходить не будут."))) void act(dropJobChat, () => { forgetAgent(); onBack(); }); };
  const re = () => redraw((n) => n + 1);
  if (over && ja) return <AgentOver x={over} ja={ja} she={she} close={() => { setOver(null); re(); }} go={setOver} run={{ on: Boolean(c?.on), busy, flip: () => void act(c?.on ? stopJobChat : again) }} />;
  const done = new Set(doneIds()), answered = (app: number | null | undefined, id: number) => Boolean(app && c?.msgs.some((y) => y.id > id && y.b.k === 'answered' && y.b.app === app));
  let d0 = '';
  return (
    <div className="page jc">
      <header className="wa-head dm-head">
        <button type="button" className="wa-back" aria-label={_t("Назад")} onClick={onBack}>←</button>
        <div className="wa-who"><span className="dm-hav">{ja ? <HelperFace she={she} size={38} /> : <SvcIcon k="jobs" size={38} />}</span><span className="wa-ht"><b>{_t("Работа")}</b><small>{ja ? (c?.on ? (she ? _t("Марьям, твоя помощница") : _t("Юсуф, твой помощник")) : _t("на паузе")) : c?.on ? _t("пишет утром, если есть новое") : _t("сейчас не присылает")}</small></span></div>
        {c && <button type="button" className="wa-hbtn" aria-label={_t("Ещё")} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>}
      </header>
      {menu && <div className="dm-menu" role="menu">{ja && near !== undefined && <button type="button" role="menuitem" onClick={() => { setMenu(false); setOver({ v: 'near' }); }}>{_t("Поиск каждый день")}</button>}{ja && <button type="button" role="menuitem" onClick={() => openJobs({ v: 'form' })}>{_t("Изменить анкету")}</button>}<button type="button" role="menuitem" className="red" onClick={drop}>{_t("Удалить чат")}</button></div>}
      <div className="jc-list">
        {c?.msgs.map((x) => {
          const d = day(x.at), sep = d !== d0; d0 = d;
          return (
            <div key={x.id}>
              {sep && <p className="jc-day">{d}</p>}
              {x.b.k === 'near' ? <div className="jc-msg"><NearMsg x={x} ja={ja} she={she} redraw={re} read={(l, msg) => setOver({ v: 'letter', j: l[0], l, msg })} /><time>{time(x.at)}</time></div> : x.b.k !== 'first' && x.b.k !== 'day' ? <Said x={x} ja={ja} inbox={Boolean(inbox)} done={done} answered={answered(x.b.app, x.id)} go={setOver} redraw={re} /> : <div className="jc-msg">
                <p>{x.b.k === 'first' ? own ? _t("Ассаляму алейкум! Здесь будут вакансии из круга «Работа по миру», каждое утро и только новые.") : _t("Ассаляму алейкум! Здесь будет работа под твою анкету, каждое утро и только новое.") : _t("Ассаляму алейкум!")} {head(x.b)}</p>
                {x.b.rows.map((j) => {
                  const [name, orig] = nameOf(j, a?.cats), p = pay(j);
                  const had = ja?.apps.some((y) => y.jid === j.id), gone = m.gone.includes(j.id);
                  const ad = (
                    <button key={j.id} type="button" className="jc-job" onClick={() => openJobs({ v: 'ad', j })}>
                      <b>{name}<i aria-hidden="true">›</i></b>
                      {orig && <small lang={j.l}>{orig}</small>}
                      <small>{[j.c, placeOf(j)].filter(Boolean).join(' · ')}</small>
                      <strong className={p ? undefined : 'none'}>{p || _t("Оплата не указана")}</strong>
                      <JobTags j={j} a={a} have={m.have} short />
                    </button>
                  );
                  return !ja ? ad : (
                    <div key={j.id} className="jc-ag">{ad}{had ? <small>{_t("Отклик отправлен ✓")}</small> : gone ? <small>{_t("Пропущена")}</small>
                      : <div className="jc-two"><button type="button" className="jb-green" onClick={() => setOver({ v: 'letter', j })}>{_t("Откликнуться")}</button><button type="button" className="tb-wh" onClick={() => { const y = readJobs(); saveJobs({ ...y, gone: [j.id, ...y.gone].slice(0, 300) }); re(); }}>{_t("Пропустить")}</button></div>}</div>
                  );
                })}
                {ja && <Advice rows={x.b.rows.filter((j) => !m.gone.includes(j.id) && !ja.apps.some((y) => y.jid === j.id))} />}
                <button type="button" className="jb-green" onClick={() => openJobs({ v: 'main' })}>{_t("Открыть всю подборку")}</button>
                {x.id === news && kzFree(a) && <KzLine />}
                <time>{time(x.at)}</time>
              </div>}
            </div>
          );
        })}
        {c && !c.msgs.length && <p className="jc-day">{c.on ? own ? _t("Новое придёт утром в 8:30 из круга «Работа по миру».") : _tj("Новое придёт утром в 8:30: {0}.", a?.cats.map((k) => CAT[k]?.n[i].toLowerCase()).join(', ') ?? '') : _t("Сообщений пока нет")}</p>}
        {c && !ja && can && a?.cats.length ? <button type="button" className="ja-card" onClick={() => openJobs({ v: 'agent' })}><HelperFace she={she} size={46} /><span><b>{seeks(she)}</b><small>{_t("Выбирает вакансии, пишет письма, пересказывает ответы")}</small></span><em aria-hidden="true">›</em></button> : null}
        {ja && c?.on && near !== undefined && !near?.near && <button type="button" className="ja-card" onClick={() => setOver({ v: 'near' })}><HelperFace she={she} size={46} /><span><b>{she ? _t("Марьям может сама обходить компании") : _t("Юсуф может сам обходить компании")}</b><small>{_t("Каждую ночь смотрит сайты рядом с тобой, утром пишет, кто ищет людей")}</small></span><em aria-hidden="true">›</em></button>}
        {ja && c?.on && near?.near && near.first && <p className="jc-day" role="status">{she ? _t("Марьям смотрит сайты компаний рядом, это около получаса") : _t("Юсуф смотрит сайты компаний рядом, это около получаса")}</p>}
        {err && <p className="jb-note" role="alert">{_t("Не получилось связаться. Попробуй ещё раз чуть позже.")}</p>}
        <div ref={end} />
      </div>
      <div className="jc-foot">
        {ja ? <button type="button" onClick={() => setOver({ v: 'apps' })}>{_t("Мои отклики")}</button> : <button type="button" onClick={() => openJobs({ v: 'form' })}>{_t("Изменить анкету")}</button>}
        {c?.on ? <button type="button" disabled={busy} onClick={() => void act(stopJobChat)}>{ja ? _t("Пауза") : _t("Не присылать")}</button>
          : a?.cats.length || m.jc ? <button type="button" disabled={busy} onClick={() => void act(again)}>{ja ? _t("Продолжить поиск") : _t("Присылать снова")}</button> : null}
      </div>
    </div>
  );
}

/** Which one to begin with: the vacancy that fits best, and only when one is clearly better. */
function Advice({ rows }: { rows: Job[] }) {
  const m = readJobs();
  if (!m.a || rows.length < 2) return null;
  const l = rows.map((j) => { const f = fitOf(j, m.a!, m.have); return { j, y: f.filter((x) => x.k === 'yes').length, n: f.length, no: f.filter((x) => x.k === 'need').length }; }).sort((x, y) => y.y - y.no - (x.y - x.no));
  if (!(l[0].y - l[0].no > l[1].y - l[1].no)) return null;
  return <p className="jc-tip">{_tj("Начать советую с этой: {0}. Подходит больше других, {1} из {2}.", [nameOf(l[0].j, m.a.cats)[0], l[0].j.c].filter(Boolean).join(', '), l[0].y, l[0].n)}</p>;
}

/** What the helper says about an application: it went, an answer came, a week of silence, an interview is near. */
function Said({ x, ja, inbox, done, answered, go, redraw }: { x: JMsg; ja: Ja | null; inbox: boolean; done: Set<number>; answered: boolean; go: (v: AV) => void; redraw: () => void }) {
  const b = x.b, j = b.rows[0] as Job | undefined, who = j ? j.c || nameOf(j)[0] : _t("Работодатель"), end = who.replace(/\.$/, ''), over = done.has(x.id) || !ja, i2 = b.info, until = b.talk ? Date.parse(b.talk) > Date.now() : false;
  const head = (t: ReactNode) => <p>{t}</p>;
  let body: ReactNode = null;
  if (b.k === 'sent') {
    const sent = _tj("Отклик ушёл: {0}. Как только ответят, сразу напишу сюда.", end);
    body = <>{head(inbox && b.via === 'mail' ? sent : _tj("Отклик ушёл: {0}. Когда ответят на твою почту, вставь письмо сюда, и я перескажу.", end))}<p>{_t("Если за 7 дней не ответят, предложу напомнить о себе.")}</p>{ja && !(inbox && b.via === 'mail') && !ja.apps.some((y) => y.id === b.app && y.mail) && <button type="button" className="tb-wh" onClick={() => go({ v: 'paste' })}>{_t("Ответ пришёл на мою почту")}</button>}</>;
  } else if (b.k === 'reply' && i2) {
    const T: Record<string, string> = { talk: _tj("Хорошая новость! {0} зовёт на разговор.", who), yes: _tj("Альхамдулиллях! {0} предлагает работу.", who), no: _tj("{0}: в этот раз отказ. Не расстраивайся, ин ша Аллах найдётся лучшее.", who), ask: _tj("{0}: ответ пришёл, у них вопрос.", who), got: _tj("{0}: отклик получили, решение будет позже.", who) };
    body = (
      <>
        <p><b>{T[i2.kind] ?? _tj("{0}: пришло письмо.", who)}</b></p>
        {i2.tell ? <p>{i2.tell}</p> : <p>{_t("Пересказать не получилось. Открой письмо целиком.")}</p>}
        {(b.talk || i2.where || i2.needs.length > 0) && <div className="jc-box">{b.talk && <TalkTime at={b.talk} zone={i2.zone} />}{i2.where && <small>{i2.where}</small>}{i2.needs.length > 0 && <small>{_tj("Просят: {0}", i2.needs.join(', '))}</small>}</div>}
        {i2.warn && <p className="jc-warn" role="note">{i2.warn}</p>}
        {ja && b.mail && <button type="button" className="link-btn" onClick={() => go({ v: 'mail', mail: b.mail! })}>{_t("Показать письмо целиком ›")}</button>}
        {!over && !answered && b.mail && i2.kind !== 'got' && (
          <>
            {i2.opts.length > 0 && <p className="jc-q">{_t("Что ответить?")}</p>}
            {i2.opts.map((o, n) => <button key={o} type="button" className={n ? 'tb-wh' : 'jb-green'} onClick={() => go({ v: 'reply', mail: b.mail!, want: o, msg: x.id })}>{o}</button>)}
            <button type="button" className="tb-wh" onClick={() => go({ v: 'reply', mail: b.mail!, want: '', msg: x.id })}>{_t("Ответить своими словами")}</button>
            {i2.needs.length > 0 && !i2.fwd && <p>{_t("Документ можно сфотографировать, я приложу его к ответу.")}</p>}
          </>
        )}
      </>
    );
  } else if (b.k === 'answered') body = head(b.files ? _tj("Ответ ушёл вместе с документом: {0}.", end) : _tj("Ответ ушёл: {0}.", end));
  else if (b.k === 'quiet') body = <>{head(_tj("{0}: прошло 7 дней, ответа нет. Напомнить о себе?", who))}{!over && j && <div className="jc-two"><button type="button" className="jb-green" onClick={() => go({ v: 'letter', j, remind: true, msg: x.id })}>{_t("Написать")}</button><button type="button" className="tb-wh" onClick={() => { setDone(x.id); redraw(); }}>{_t("Не нужно")}</button></div>}</>;
  else body = <>{head(b.k === 'eve' ? _tj("Завтра разговор: {0}.", end) : _tj("Скоро разговор: {0}. Пусть Аллах облегчит!", end))}{b.talk && <div className="jc-box"><TalkTime at={b.talk} /></div>}{j && until && <button type="button" className="jb-green" onClick={() => openJobs({ v: 'prep', ad: adOf(j) })}>{_t("Потренироваться")}</button>}</>;
  const prep = b.app && j && !done.has(-x.id) && until && !answered && (b.k === 'answered' || (b.k === 'reply' && over)); // -id: «Позже»
  return <><div className="jc-msg">{body}<time>{time(x.at)}</time></div>{prep && ja && <Prep app={b.app!} j={j!} id={x.id} redraw={redraw} />}</>;
}
