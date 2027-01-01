// The circle «Работа по миру» (mockup approved by Ильгиз 01.01.2027, /mnt/project-files/jobs-circle/mockup.png): a digest in the feed, the
// whole digest, the circle, «Присылать в Личные». The digests are made by api/_jobsCircle.js; a vacancy opens inside «Работа».
import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { LANG, _t, _tj } from '../i18n';
import { CAT, LANDS, SRC, type Job } from '../jobsRules';
import { feed, readJobs, saveJobs, saveJobsPush, type JobsMine, type JcWish } from '../jobs';
import { postHit, type Post, type PostCardPic } from '../posts';
import { inJobs, joinJobs, noteAd, takeJobsCircle, useInJobs, useJobsPosts } from '../jobsCircle';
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
function Sub({ posts, back }: { posts: Post[]; back: () => void }) {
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
    history.back(); setTimeout(() => { history.back(); setTimeout(openJobChat, 120); }, 120);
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

// ───── the circle ─────
export function JobsCircle({ onBack }: { onBack: () => void }) {
  const api = useJobsPosts(true), joined = useInJobs(), [sub, setSub] = useState(false), [chat, setChat] = useState(false), [want] = useState(takeJobsCircle), [open, setOpen] = useState(want);
  useEffect(() => { track('jobs', 'circle'); void jobChatReady().then(setChat); }, []);
  const posts = (api.d?.posts ?? []).filter((p) => p.card?.jobs), dig = open ? posts.find((p) => p.id === open) : undefined;
  let top: ReactNode = null;
  if (sub) top = <Sub posts={posts} back={() => setSub(false)} />;
  else if (dig) top = <Digest c={dig.card!} at={dig.at} post={dig.id} back={() => setOpen(0)} />;
  return (
    <div className="page oc-page jcx">
      <div className="wa-ibar"><button type="button" aria-label={_t("Назад")} onClick={onBack}><Ic e="←" /></button><b>{_t("Круг")}</b></div>
      <div className="jcx-top"><SvcIcon k="jobs" size={60} /><span><h1>{_t("Работа по миру")}</h1><small>{_t("Открытый круг · 2 подборки в день")}</small></span></div>
      <p className="oc-sub">{_t("Удалённая работа и хорошо оплачиваемые места в Европе. Без алкоголя, азартных игр и кредитов под процент. Подборки делает Катиба, обсуждать можно под каждой.")}</p>
      <div className="jcx-two">
        <button type="button" className={joined ? 'tb-wh' : 'jb-green'} aria-pressed={joined} onClick={() => joinJobs(!inJobs())}>{joined ? _t("Ты в круге ✓") : _t("Вступить")}</button>
        {chat && <button type="button" className="tb-wh" onClick={() => setSub(true)}>{_t("Присылать в Личные")}</button>}
      </div>
      <PostFeed code={null} api={api} place="jobs" seenKey="jobs" empty={_t("Скоро здесь появится первая подборка.")} />
      <div className="jcx-own"><b>{_t("Ищешь что-то своё?")}</b><p>{_t("В сервисе «Работа» поиск по профессии и стране.")}</p><button type="button" className="jb-green" onClick={() => openJobs({ v: 'main' })}>{_t("Открыть «Работу»")}</button></div>
      {top}
    </div>
  );
}
