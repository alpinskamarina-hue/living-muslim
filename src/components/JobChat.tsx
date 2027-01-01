// The chat «Работа» among the personal chats: its row in «Чаты» and the chat itself (src/jobsChat.ts).
import { useEffect, useRef, useState } from 'react';
import type { AppState } from '../types';
import { LANG, _t, _tj } from '../i18n';
import { CAT } from '../jobsRules';
import { readJobs, saveJobs, saveJobsPush } from '../jobs';
import { openJobs, seenJobChat, useJobChat, type JChat, type JMsg } from '../jobsChat';
import { dropJobChat, setJobChat, stopJobChat } from '../jobsChatSet';
import { syncPush } from '../push';
import { track } from '../usage';
import { JobTags, nameOf, pay, placeOf } from './JobCard';
import { SvcIcon } from './SvcIcon';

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
        <span className="wa-l2"><span>{!m ? _t("Здесь появятся вакансии для тебя") : `${m.b.k === 'first' ? _t("Вакансии для тебя") : _tj("Свежих вакансий: {0}", m.b.n)}: ${cats}`}</span>{c.unread > 0 && <em>{c.unread}</em>}</span>
      </span>
    </button>
  );
}

export function JobChat({ state, onBack }: { state: AppState; onBack: () => void }) {
  const c = useJobChat(true);
  const [menu, setMenu] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const last = c?.msgs[c.msgs.length - 1]?.id ?? 0;
  const m = readJobs(), a = m.a;
  useEffect(() => { track('jobs', 'chat'); }, []);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); void seenJobChat(); }, [last]);
  const push = (changed: boolean) => { const r = state.settings.reminders; if (changed && r?.on) void syncPush(state.settings, r); };
  const act = async (f: () => Promise<boolean | null>, then?: () => void) => { setBusy(true); setErr(false); const r = await f(); setBusy(false); if (r === null) setErr(true); else { push(r); then?.(); } };
  const again = async () => { const y = { ...readJobs(), morning: true, chat: true }; if (!(await setJobChat(true, y))) return null; saveJobs(y); return saveJobsPush(y); };
  const drop = () => { setMenu(false); if (confirm(_t("Удалить чат «Работа»? Сообщения пропадут, новые приходить не будут."))) void act(dropJobChat, onBack); };
  let d0 = '';
  return (
    <div className="page jc">
      <header className="wa-head dm-head">
        <button type="button" className="wa-back" aria-label={_t("Назад")} onClick={onBack}>←</button>
        <div className="wa-who"><span className="dm-hav"><SvcIcon k="jobs" size={38} /></span><span className="wa-ht"><b>{_t("Работа")}</b><small>{c?.on ? _t("пишет утром, если есть новое") : _t("сейчас не присылает")}</small></span></div>
        {c && <button type="button" className="wa-hbtn" aria-label={_t("Ещё")} aria-expanded={menu} onClick={() => setMenu(!menu)}>⋯</button>}
      </header>
      {menu && <div className="dm-menu" role="menu"><button type="button" role="menuitem" className="red" onClick={drop}>{_t("Удалить чат")}</button></div>}
      <div className="jc-list">
        {c?.msgs.map((x) => {
          const d = day(x.at), sep = d !== d0; d0 = d;
          return (
            <div key={x.id}>
              {sep && <p className="jc-day">{d}</p>}
              <div className="jc-msg">
                <p>{x.b.k === 'first' ? _t("Ассаляму алейкум! Здесь будет работа под твою анкету, каждое утро и только новое.") : _t("Ассаляму алейкум!")} {head(x.b)}</p>
                {x.b.rows.map((j) => {
                  const [name, orig] = nameOf(j, a?.cats), p = pay(j);
                  return (
                    <button key={j.id} type="button" className="jc-job" onClick={() => openJobs({ v: 'ad', j })}>
                      <b>{name}<i aria-hidden="true">›</i></b>
                      {orig && <small lang={j.l}>{orig}</small>}
                      <small>{[j.c, placeOf(j)].filter(Boolean).join(' · ')}</small>
                      <strong className={p ? undefined : 'none'}>{p || _t("Оплата не указана")}</strong>
                      <JobTags j={j} a={a} have={m.have} short />
                    </button>
                  );
                })}
                <button type="button" className="jb-green" onClick={() => openJobs({ v: 'main' })}>{_t("Открыть всю подборку")}</button>
                <time>{time(x.at)}</time>
              </div>
            </div>
          );
        })}
        {c && !c.msgs.length && <p className="jc-day">{c.on ? _tj("Новое придёт утром в 8:30: {0}.", a?.cats.map((k) => CAT[k]?.n[i].toLowerCase()).join(', ') ?? '') : _t("Сообщений пока нет")}</p>}
        {err && <p className="jb-note" role="alert">{_t("Не получилось связаться. Попробуй ещё раз чуть позже.")}</p>}
        <div ref={end} />
      </div>
      <div className="jc-foot">
        <button type="button" onClick={() => openJobs({ v: 'form' })}>{_t("Изменить анкету")}</button>
        {c?.on ? <button type="button" disabled={busy} onClick={() => void act(stopJobChat)}>{_t("Не присылать")}</button>
          : a?.cats.length ? <button type="button" disabled={busy} onClick={() => void act(again)}>{_t("Присылать снова")}</button> : null}
      </div>
    </div>
  );
}
