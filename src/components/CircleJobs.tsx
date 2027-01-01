// The circle «Работа по миру» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs-circle/mockup.png): a digest in the feed, the
// whole digest, the circle, «Присылать в Личные». The digests are made by api/_jobsCircle.js; a vacancy opens inside «Работа».
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LANG, _t, _tj } from '../i18n';
import { CAT, LANDS, SRC, type Job } from '../jobsRules';
import { feed, readJobs, saveJobs, saveJobsPush, type JobsMine, type JcWish } from '../jobs';
import { postHit, type Post, type PostCardPic } from '../posts';
import { joinJobs, muteJobs, noteAd, takeJobsCircle, useInJobs, useJobsGroup, useJobsPosts } from '../jobsCircle';
import { openShare } from '../social';
import { plural } from '../dates';
import { jobChatReady, loadJobChat, openJobChat, openJobs } from '../jobsChat';
import { setJobChat } from '../jobsChatSet';
import { nickGate } from '../nickPick';
import { useLayer } from '../layer';
import { track } from '../usage';
import { JobTags, L, fmt, isLocal, nameOf, pay, placeOf } from './JobCard';
import { JobShare } from './JobShare';
import { PostFeed } from './Posts';
import { SvcIcon } from './SvcIcon';
import { Ic } from './LIcon';

const JobsTalk = lazy(() => import('./JobsTalk').then((m) => ({ default: m.JobsTalk })));

type Pic = PostCardPic;
const en = LANG === 'en';
const rowsOf = (c: Pic) => c.jobs?.rows ?? [];
const gone = (c: Pic, j: Job) => Boolean(c.jobs?.off?.includes(j.id)) || (j.ex > 0 && j.ex * 1000 < Date.now());
/** «… Kč в месяц» breaks before «в месяц», not inside it. */
const pays = (j: Job) => pay(j).replace(/ ([^\s\d]+) ([^\s\d]+)$/, ' $1\u00a0$2');
const title = (c: Pic) => (en && c.t_en) || c.t;
const euros = (j: Job) => { const e = [...new Set((j.sal?.e ?? []).filter(Boolean))]; return e.length ? `≈ ${e.map(fmt).join('–')} €` : ''; };

/** hard: the post stands alone over the page (a link, the comments): the app is opened anew at the vacancy. */
function openAd(j: Job, post: number, hard?: boolean) {
  if (post) postHit([post], 'o');
  noteAd(j.id); track('jobs', 'circle-ad');
  openJobs({ v: 'ad', j, post });
  if (hard) location.href = '/app/?go=jobs';
}

function Card({ j, c, post, hard }: { j: Job; c: Pic; post: number; hard?: boolean }) {
  const [name, orig] = nameOf(j), off = gone(c, j), [n, setN] = useState(0), cat = j.cat[0], w = SRC[j.s].where;
  useEffect(() => {
    if (!off || !CAT[cat]) return undefined;
    let on = true;
    void feed(w === 'remote' ? 'set=remote' : w === 'lv' ? 'set=lv' : `set=${w}&cat=${cat}`).then((f) => { if (on) setN(f?.rows.filter((x) => x.cat.includes(cat) && x.id !== j.id).length ?? 0); });
    return () => { on = false; };
  }, [off]); // eslint-disable-line react-hooks/exhaustive-deps
  if (off) return (
    <div className="jcx-ad off">
      <b>{name}</b><small>{placeOf(j)}</small>
      <span className="jb-tags"><i className="jb-gd no">{_t("Уже закрыта")}</i></span>
      {n > 0 && <button type="button" className="tb-wh" onClick={() => { openJobs({ v: 'like', j, post }); if (hard) location.href = '/app/?go=jobs'; }}>{_tj("Похожие вакансии: {0}", n)}</button>}
    </div>
  );
  return (
    <div className="jcx-ad">
      <button type="button" onClick={() => openAd(j, post, hard)}>
        <b>{name}<i aria-hidden="true">›</i></b>
        {orig && <small lang={j.l}>{orig}</small>}
        <small>{[j.c, placeOf(j)].filter(Boolean).join(' · ')}</small>
        <strong>{pay(j)}</strong>{euros(j) && <small>{euros(j)}</small>}
        <JobTags j={j} a={null} have={[]} short mail />
      </button>
      <div className="jcx-end"><small className="jcx-src">{_t("Источник:")} <a href={j.u} target="_blank" rel="noopener">{SRC[j.s].n}</a></small><JobShare j={j} cls="jcx-sh" /></div>
    </div>
  );
}

const dayName = (at: string) => { const d = new Date(at), y = new Date(); y.setDate(y.getDate() - 1); return d.toDateString() === new Date().toDateString() ? _t("сегодня") : d.toDateString() === y.toDateString() ? _t("вчера") : d.toLocaleDateString(en ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long' }); };
/** The whole digest over the page. */
export function Digest({ c, at, post, back }: { c: Pic; at: string; post: number; back: () => void }) {
  useLayer(true, back);
  const l = rowsOf(c), open = l.filter((j) => !gone(c, j)).length;
  return createPortal(
    <div className="lm-newsov jcx">
      <div className="page oc-page">
        <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{c.jobs?.k === 'remote' ? _t("Удалёнка") : _t("Европа")}, {dayName(at)}</b><small className="jcx-n">{_tj("{0} из {1}", open, l.length)}</small></div>
        {l.map((j) => <Card key={j.id} j={j} c={c} post={post} />)}
        <p className="tiny oc-pad">{_t("Закрытые вакансии гаснут сами. Через 14 дней подборка уходит из ленты.")}</p>
      </div>
    </div>, document.body);
}

/** A digest inside a post: the title, the first two open ones and «Смотреть все». alone: all of them at once, without another screen. */
export function JobsPost({ p, alone }: { p: Post; alone?: boolean }) {
  const [open, setOpen] = useState(false), c = p.card!, l = rowsOf(c), two = l.filter((j) => !gone(c, j)).slice(0, 2);
  const show = () => { postHit([p.id], 'o'); setOpen(true); };
  const hero = <><b>{title(c)}</b><small>{(en && c.s_en) || c.s}</small></>;
  if (alone) return <div className="jcx"><div className={`jcx-hero ${c.jobs?.k}`}>{hero}</div>{l.map((j) => <Card key={j.id} j={j} c={c} post={p.id} hard />)}</div>;
  return (
    <div className="jcx">
      <button type="button" className={`jcx-hero ${c.jobs?.k}`} onClick={show}>{hero}</button>
      {two.map((j) => (
        <button key={j.id} type="button" className="jcx-li" onClick={() => openAd(j, p.id)}>
          <span><b>{nameOf(j)[0]}</b><small>{placeOf(j)}</small></span><strong>{pays(j)}{isLocal(j) && euros(j) && <small>{euros(j)}</small>}</strong>
        </button>
      ))}
      <button type="button" className="jb-green" onClick={show}>{_tj("Смотреть все {0}", l.length)}</button>
      {open && <Digest c={c} at={p.at} post={p.id} back={() => setOpen(false)} />}
    </div>
  );
}

// ───── «Присылать в Личные» ─────
const Sw = ({ on, set, t, s }: { on: boolean; set: (v: boolean) => void; t: string; s?: string }) => (
  <div className="jcx-sw"><span><b>{t}</b>{s && <small>{s}</small>}</span><button type="button" role="switch" className="jb-sw" aria-checked={on} aria-label={t} onClick={() => set(!on)}><i /></button></div>
);
const first = (m: JobsMine): JcWish => m.jc ?? { r: m.a ? m.a.how.some((h) => h !== 'near') : true, e: m.a ? m.a.how.includes('near') : true, prof: Boolean(m.a?.cats.length), oa: Boolean(m.a?.visa), oh: false };
/** The same morning chat «Работа» (src/jobsChatSet.ts), not a second one: here one only chooses what comes. */
function Sub({ posts, back, steps }: { posts: Post[]; back: () => void; /** screens under this one */ steps: number }) {
  useLayer(true, back);
  const [m] = useState(readJobs), [w, setW] = useState<JcWish>(() => first(m)), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const cats = m.a?.cats ?? [], up = (p: Partial<JcWish>) => setW((x) => ({ ...x, ...p })), none = !w.r && !w.e;
  const form = () => openJobs({ v: 'form' });
  const go = async () => {
    setBusy(true); setErr('');
    const y: JobsMine = { ...readJobs(), jc: w, morning: true, chat: true };
    const today = w.prof ? [] : posts.filter((p) => Date.now() - Date.parse(p.at) < 2 * 864e5).flatMap((p) => rowsOf(p.card!).filter((j) => !gone(p.card!, j) && (isLocal(j) ? w.e && (!w.oa || j.f.abroad) && (!w.oh || j.f.house) : w.r)));
    const ok = await setJobChat(true, y, today);
    setBusy(false);
    if (!ok) { setErr(_t("Не получилось связаться. Попробуй ещё раз чуть позже.")); return; }
    saveJobs(y); saveJobsPush(y); track('jobs', 'circle-sub'); await loadJobChat();
    // this screen and the circle take their own steps back first, then the chat opens: together they would take its step too
    const up1 = (n: number) => { history.back(); setTimeout(() => (n ? up1(n - 1) : openJobChat()), 120); };
    up1(steps);
  };
  return createPortal(
    <div className="lm-newsov jcx">
      <div className="page oc-page">
        <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{_t("Присылать в Личные")}</b></div>
        <h2 className="jcx-h">{_t("Что присылать?")}</h2>
        <Sw on={w.r} set={(r) => up({ r })} t={_t("Удалёнка")} s={_t("Работа из дома")} />
        <Sw on={w.e} set={(e) => up({ e })} t={_t("Европа")} s={Object.values(LANDS).map(L).join(', ')} />
        <div className="jcx-box">
          <Sw on={w.prof} set={(prof) => (prof && !cats.length ? form() : up({ prof }))} t={_t("Только моя профессия")} s={cats.length ? cats.map((c) => L(CAT[c].n)).join(', ') : _t("Без неё придут вакансии из подборок круга")} />
          <button type="button" className="tb-wh" onClick={form}>{cats.length ? _t("Изменить") : _t("Выбрать профессию")}</button>
        </div>
        {w.e && <Sw on={w.oa} set={(oa) => up({ oa })} t={_t("Только где берут не из ЕС")} s={_t("Если нет европейского паспорта")} />}
        {w.e && <Sw on={w.oh} set={(oh) => up({ oh })} t={_t("Только с жильём")} />}
        <div className="jcx-sw"><span><small>{_t("Когда")}</small><b>{_t("Каждое утро, 08:30")}</b></span></div>
        <button type="button" className="tb-gold" disabled={busy || none} onClick={() => { if (nickGate('job', '', () => void go())) void go(); }}>{busy ? _t("Включаю…") : _t("Присылать")}</button>
        {err && <p className="jb-note" role="alert">{err}</p>}
        <p className="tiny">{none ? _t("Выбери удалёнку или Европу.") : _t("До 5 вакансий в день, в чат «Работа» в «Круг → Чаты». Отключить можно в самом чате. Сервер узнает только этот выбор, профессии, страны и языки из анкеты.")}</p>
      </div>
    </div>, document.body);
}

// ───── the circle: an open group (mockup approved 01.01.2027, /mnt/project-files/jobs-circle/member/mockup.png) ─────
const people = (n: number) => `${n.toLocaleString(en ? 'en-GB' : 'ru-RU')} ${plural(n, _t("участник"), _t("участника"), _t("участников"))}`;
const invite = () => {
  const url = 'https://living-muslim.app/app/?go=jobscircle', h = _t("Открытый круг «Работа по миру»"), text = `${h}. ${_t("Удалённая работа и хорошо оплачиваемые места в Европе. Две подборки в день.")}`;
  track('jobs', 'circle-invite');
  openShare({ k: 't', text: `${text}\n${url}`, from: 'Living Muslim', h, url, ext: `${text}\n${url}` });
};

/** «О круге»: a tap on the name. What used to be buttons of the circle. */
function About({ n, mute, chat, onSub, back }: { n: number; mute: boolean | null; chat: boolean; onSub: () => void; back: () => void }) {
  useLayer(true, back);
  const [err, setErr] = useState(false), [busy, setBusy] = useState(false);
  const leave = async () => {
    if (busy || !confirm(_t("Выйти из круга «Работа по миру»?"))) return;
    setBusy(true); const ok = await joinJobs(false); setBusy(false); setErr(!ok);
    if (ok) history.back();
  };
  return createPortal(
    <div className="lm-newsov jcx">
      <div className="page oc-page">
        <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={() => history.back()}><Ic e="←" /></button><b>{_t("О круге")}</b></div>
        <div className="jcx-abt"><SvcIcon k="jobs" size={72} /><h1>{_t("Работа по миру")}</h1><small>{n ? _t("Открытый круг · {0}", people(n)) : _t("Открытый круг · 2 подборки в день")}</small></div>
        {chat && <button type="button" className="jcx-sw jcx-go" onClick={onSub}><span><b>{_t("Присылать в Личные")}</b><small>{_t("До 5 вакансий каждое утро, 08:30")}</small></span><i aria-hidden="true">›</i></button>}
        {mute !== null && <Sw on={mute} set={(v) => void muteJobs(v).then((ok) => setErr(!ok))} t={_t("Без звука")} s={_t("Ответы тебе в общении без уведомлений")} />}
        <button type="button" className="jcx-sw jcx-go" onClick={invite}><span><b>{_t("Пригласить друга")}</b><small>{_t("Круг, WhatsApp, Telegram или ссылка")}</small></span><i aria-hidden="true">›</i></button>
        <button type="button" className="jcx-sw jcx-go" onClick={() => openJobs({ v: 'main' })}><span><b>{_t("Найти своё")}</b><small>{_t("Поиск по профессии и стране в «Работе»")}</small></span><i aria-hidden="true">›</i></button>
        <div className="jcx-sw"><span><b>{_t("Что здесь")}</b><small>{_t("Удалённая работа и хорошо оплачиваемые места в Европе. Без алкоголя, азартных игр и кредитов под процент. Подборки делает Катиба.")}</small></span></div>
        {n > 0 && <div className="jcx-sw"><span><b>{_t("Кто в круге")}</b><small>{_t("Видно только число. Имя видно у тех, кто сам написал: искать работу это личное дело.")}</small></span></div>}
        {err && <p className="jb-note" role="alert">{_t("Не получилось связаться. Попробуй ещё раз чуть позже.")}</p>}
        <button type="button" className="jcx-out" disabled={busy} onClick={() => void leave()}>{_t("Выйти из круга")}</button>
      </div>
    </div>, document.body);
}

export function JobsCircle({ onBack }: { onBack: () => void }) {
  const api = useJobsPosts(true), joined = useInJobs(), g = useJobsGroup(true), [sub, setSub] = useState(false), [about, setAbout] = useState(false), [chat, setChat] = useState(false);
  const [want] = useState(takeJobsCircle), [open, setOpen] = useState(Math.max(0, want)), [talk, setTalk] = useState(want < 0), [busy, setBusy] = useState(false), [err, setErr] = useState(false);
  useEffect(() => { track('jobs', 'circle'); void jobChatReady().then(setChat); }, []);
  const posts = (api.d?.posts ?? []).filter((p) => p.card?.jobs), dig = open ? posts.find((p) => p.id === open) : undefined, n = g?.n ?? 0;
  const join = async () => { setBusy(true); setErr(!(await joinJobs(true))); setBusy(false); };
  const back = <button type="button" aria-label={_t("Назад")} onClick={onBack}><Ic e="←" /></button>;
  let top: ReactNode = null;
  if (dig) top = <Digest c={dig.card!} at={dig.at} post={dig.id} back={() => setOpen(0)} />;
  const feedOf = <PostFeed code={null} api={api} place="jobs" seenKey="jobs" empty={_t("Скоро здесь появится первая подборка.")} />;
  if (!joined) return (
    <div className="page oc-page jcx">
      <div className="wa-ibar">{back}<b>{_t("Круг")}</b></div>
      <div className="jcx-top"><SvcIcon k="jobs" size={60} /><span><h1>{_t("Работа по миру")}</h1><small>{n ? _t("Открытый круг · {0}", people(n)) : _t("Открытый круг · 2 подборки в день")}</small></span></div>
      <p className="oc-sub">{_t("Удалённая работа и хорошо оплачиваемые места в Европе. Две подборки в день.")}</p>
      <button type="button" className="jb-green jcx-join" disabled={busy} onClick={() => void join()}>{_t("Вступить")}</button>
      {err && <p className="jb-note" role="alert">{_t("Не получилось связаться. Попробуй ещё раз чуть позже.")}</p>}
      {feedOf}
      <div className="jcx-own"><b>{_t("Ищешь что-то своё?")}</b><p>{_t("В сервисе «Работа» поиск по профессии и стране.")}</p><button type="button" className="jb-green" onClick={() => openJobs({ v: 'main' })}>{_t("Открыть «Работу»")}</button></div>
      {top}
    </div>
  );
  return (
    <div className={`page oc-page jcx jcx-in${talk && g ? ' jcx-chat' : ''}`}>
      <div className="jcx-hd">
      <div className="wa-ibar jcx-bar">{back}<button type="button" className="jcx-name" onClick={() => setAbout(true)}><SvcIcon k="jobs" size={38} /><span><b>{_t("Работа по миру")}</b><small>{n ? people(n) : _t("2 подборки в день")}</small></span></button><button type="button" aria-label={_t("О круге")} onClick={() => setAbout(true)}><Ic e="⋯" /></button></div>
      {g && (
        <div className="oc-seg jcx-seg" role="tablist">
          <button type="button" role="tab" aria-selected={!talk} onClick={() => { setTalk(false); window.scrollTo(0, 0); }}>{_t("Вакансии")}</button>
          <button type="button" role="tab" aria-selected={talk} onClick={() => setTalk(true)}>{en ? 'Chat' : _t("Общение")}{!talk && g.new > 0 && <em className="dm-segn">{g.new > 99 ? '99+' : g.new}</em>}</button>
        </div>
      )}
      </div>
      {talk && g ? <Suspense fallback={null}><JobsTalk /></Suspense> : feedOf}
      {top}
      {about && <About n={n} mute={g ? g.mute : null} chat={chat} onSub={() => setSub(true)} back={() => setAbout(false)} />}
      {sub && <Sub posts={posts} back={() => setSub(false)} steps={2} />}
    </div>
  );
}
