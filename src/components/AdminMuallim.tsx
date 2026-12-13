import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import {
  MU_DEF, MU_STATUS, muallimAct, muallimCfg, muallimIdeas, muallimLoad, muallimOrder, muallimRedo, muallimSources, muEst, muReady, muUsd, muWaiting,
  type MuCfg, type MuIdea, type MuJob, type MuSources, type MuState,
} from '../muallim';

// «Штаб» → Муаллим · учитель (13.12.2026, макет /mnt/project-files/courses-muallim/mockup.png, утверждён).
// Работа: заказать курс, что он делает сейчас, курсы, которые ждут проверки. Проверка: каждый урок видео + сцены,
// «Переделать сцену» словами, «Проверено» для курса о вере, «Опубликовать». Спросить: его чат.

type Card = { key: string; tag: [string, string]; rank: number; node: JSX.Element };

const errText = (r: { error?: string; text?: string }) =>
  r.text || (r.error === 'nosecret' ? 'На сервере нет PUSH_SECRET.' : r.error === 'owner' ? 'Это может только владелец.' : r.error === 'net' ? 'Нет связи.' : r.error === 'nokey' ? 'На сервере нет ключа Claude.' : `Не получилось: ${r.error}`);
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const titleOf = (j: MuJob) => j.course?.ru?.title || j.topic;
const minOf = (j: MuJob) => Math.round(Object.entries(j.media?.vid || {}).filter(([k]) => k.startsWith('ru:')).reduce((a, [, v]) => a + (v.d || 0), 0) / 60);

/** «Решить» у Хадиджи: a course that is ready waits for «Опубликовать». */
export function muallimCards(s: MuState | null, reload: () => void): Card[] {
  if (!s?.cfg?.hired) return [];
  return muWaiting(s).slice(0, 6).map((j) => ({ key: `mu${j.id}`, tag: ['курс', 'q'] as [string, string], rank: 5, node: <ReadyCard j={j} reload={reload} /> }));
}
/** «Сделали сами»: what was published in the last day. */
export function muallimDone(s: MuState | null): string[] {
  const day = (s?.jobs ?? []).filter((j) => j.status === 'live' && j.published && Date.parse(j.published) > Date.now() - 86400000);
  return day.length ? [`Муаллим: на сайте курсы ${day.map((j) => `«${titleOf(j)}»`).join(', ')}`] : [];
}

function ReadyCard({ j, reload }: { j: MuJob; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const faith = j.kind === 'faith';
  const go = async (a: 'publish' | 'check') => {
    setBusy(a); setMsg('');
    const r = await muallimAct(j.id, a, a === 'check' ? { on: true } : {});
    if (r.error) setMsg(errText(r)); else reload();
    setBusy('');
  };
  return (
    <div className="mu-ready">
      <p><b>«{titleOf(j)}»</b> · {j.course?.ru?.lessons?.length || j.n} видео-уроков · {minOf(j)} мин · {faith ? 'вера, бесплатно' : 'навык, €1'} · {muUsd(j.cost)}</p>
      {faith && !j.checked && <p className="tiny">Курс о вере: сначала посмотри сам или отправь имаму, потом «Проверено».</p>}
      <div className="row-btns">
        <button type="button" className="link-btn" onClick={() => { try { sessionStorage.setItem('lm.muJob', String(j.id)); } catch { /* */ } location.assign('/app/?go=muallim'); }}>Смотреть</button>
        {faith && !j.checked ? <button type="button" className="pri-btn" disabled={!!busy} onClick={() => go('check')}>{busy ? '…' : 'Проверено'}</button>
          : <button type="button" className="pri-btn" disabled={!!busy} onClick={() => go('publish')}>{busy ? '…' : 'Опубликовать'}</button>}
      </div>
      {msg && <p className="tiny hk-warn">{msg}</p>}
    </div>
  );
}

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="amn-connect">
      <div className="amn-hire mu-hire">
        <TeamFace id="muallim" size={64} />
        <h3>Муаллим · учитель</h3>
        <p>Делает наши короткие видеокурсы: 3–8 уроков по 5–7 минут. Ты даёшь тему и источники (книги, видео экспертов), он пишет уроки своими словами, озвучивает, рисует, собирает видео и ждёт твоего «Опубликовать».</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Умеет</b>план и уроки по книгам из «Обучения» и полки Кутуби · субтитры видео с YouTube · голос диктора (Google) · картинки и одна живая сцена в уроке · сборка видео · задание и 3 вопроса · английская версия<br /><b className="no">✕ Не делает</b>не публикует сам · курс о вере без твоего «Проверено» не выходит · не копирует чужие видео · не меняет цены и оплату</div>
      <button type="button" className="pri-btn big-btn mu-btn" disabled={busy} onClick={async () => {
        setBusy(true); setErr('');
        const r = await muallimCfg({ hired: true });
        if (r.error) setErr(errText(r)); else onDone();
        setBusy(false);
      }}>{busy ? 'Нанимаю…' : 'Нанять Муаллима'}</button>
      {err && <p className="tiny hk-warn">{err}</p>}
      <p className="tiny">Курс стоит примерно $4–9. Лимиты: $10 за курс и $40 в неделю, поменять можно в «Правилах».</p>
    </div>
  );
}

const ytLine = (s: string) => s.split(/[\s,]+/).map((x) => x.trim()).filter((x) => /youtu\.?be/.test(x));

function Order({ s, idea, onDone, onCancel }: { s: MuState; idea?: MuIdea | null; onDone: () => void; onCancel: () => void }) {
  const [topic, setTopic] = useState(idea?.t || '');
  const [who, setWho] = useState('');
  const [kind, setKind] = useState<'faith' | 'skill'>(idea?.kind || 'skill');
  const [n, setN] = useState(6);
  const [en, setEn] = useState(false);
  const [voice, setVoice] = useState<'m' | 'f'>('m');
  const [src, setSrc] = useState<MuSources | null>(null);
  const [docs, setDocs] = useState<number[]>([]);
  const [books, setBooks] = useState<number[]>([]);
  const [yt, setYt] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => { muallimSources().then((r) => setSrc(r.error ? { docs: [], books: [] } : r)); }, []);
  const langs = en ? ['ru', 'en'] : ['ru'];
  const est = muEst(n, langs);
  const tog = (a: number[], id: number) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]);
  const links = ytLine(yt);
  const lim = s.cfg.limit_course ?? MU_DEF.limit_course;
  return (
    <div className="mu-order">
      <h4>Заказать курс</h4>
      <label className="mu-f">Тема<input value={topic} maxLength={200} placeholder="Например: Тайм-менеджмент по сунне" onChange={(e) => setTopic(e.target.value)} /></label>
      <label className="mu-f">Для кого (по желанию)<input value={who} maxLength={300} placeholder="Например: братья и сёстры, которые работают и учатся" onChange={(e) => setWho(e.target.value)} /></label>
      <div className="mu-seg" role="group" aria-label="Вид курса">
        <button type="button" aria-pressed={kind === 'skill'} onClick={() => setKind('skill')}>Навык · €1</button>
        <button type="button" aria-pressed={kind === 'faith'} onClick={() => setKind('faith')}>Вера · бесплатно</button>
      </div>
      {kind === 'faith' && <p className="tiny">Курс о вере: только по проверенным источникам. На сайт после твоего «Проверено».</p>}
      <div className="mu-row">
        <label className="mu-f">Уроков<select value={n} onChange={(e) => setN(Number(e.target.value))}>{[3, 4, 5, 6, 7, 8].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
        <label className="mu-f">Голос<select value={voice} onChange={(e) => setVoice(e.target.value as 'm' | 'f')}><option value="m">Мужской</option><option value="f">Женский</option></select></label>
        <label className="mu-chk"><input type="checkbox" checked={en} onChange={(e) => setEn(e.target.checked)} /> + English</label>
      </div>
      <div className="mu-src">
        <b>Источники</b>
        <p className="tiny">Он пересказывает своими словами и в конце пишет «Источники». Платный курс не по одному чужому видео.</p>
        {!src && <p className="tiny">Загружаю…</p>}
        {src && !src.docs.length && !src.books.length && <p className="tiny">В «Обучении» и у Кутуби пока нет материалов. Можно дать ссылки YouTube или текст ниже.</p>}
        {src?.docs.slice(0, 30).map((d) => <label key={`d${d.id}`} className="mu-chk"><input type="checkbox" checked={docs.includes(d.id)} onChange={() => setDocs(tog(docs, d.id))} disabled={!docs.includes(d.id) && docs.length >= 6} /> 📄 {d.title}{d.pages ? ` · ${d.pages} стр.` : ''}</label>)}
        {src?.books.slice(0, 30).map((b) => <label key={`b${b.id}`} className="mu-chk"><input type="checkbox" checked={books.includes(b.id)} onChange={() => setBooks(tog(books, b.id))} disabled={!books.includes(b.id) && books.length >= 4} /> 📚 {b.title}{b.author ? ` — ${b.author}` : ''}</label>)}
        <label className="mu-f">Видео экспертов на YouTube (до 5 ссылок)<textarea rows={2} value={yt} placeholder="https://youtu.be/…" onChange={(e) => setYt(e.target.value)} /></label>
        {links.length > 0 && <p className="tiny">Ссылок: {Math.min(links.length, 5)}. Он прочитает субтитры, видео не копирует.</p>}
        <label className="mu-f">Свой текст или заметки (по желанию)<textarea rows={3} value={text} maxLength={20000} onChange={(e) => setText(e.target.value)} /></label>
      </div>
      <p className="mu-est">Примерно <b>{muUsd(est)}</b> и 30–60 минут · лимит курса {muUsd(lim)}</p>
      <div className="row-btns">
        <button type="button" className="link-btn" onClick={onCancel}>Отмена</button>
        <button type="button" className="pri-btn mu-btn" disabled={busy || topic.trim().length < 3} onClick={async () => {
          setBusy(true); setMsg('');
          const r = await muallimOrder({ topic: topic.trim(), who: who.trim(), kind, n, langs, voice, src: { docs, books, yt: links.slice(0, 5), text } });
          setBusy(false);
          if (r.error) setMsg(errText(r)); else onDone();
        }}>{busy ? 'Отправляю…' : 'Заказать'}</button>
      </div>
      {msg && <p className="tiny hk-warn">{msg}</p>}
    </div>
  );
}

function JobRow({ j, open }: { j: MuJob; open: () => void }) {
  const [t, c] = MU_STATUS[j.status];
  return (
    <button type="button" className="mu-job" onClick={open}>
      <span className="mu-job-h"><b>{titleOf(j)}</b><span className={`mu-pill p-${c}`}>{t}</span></span>
      {(j.status === 'new' || j.status === 'write' || j.status === 'media') && <span className="mu-bar"><i style={{ width: `${Math.max(3, j.prog)}%` }} /></span>}
      <span className="tiny">{j.step || ''}{j.err && j.status !== 'fail' ? ` · ${j.err}` : ''} · {muUsd(j.cost)}{j.est ? ` из ~${muUsd(j.est)}` : ''} · {when(j.created)}</span>
    </button>
  );
}

function Scene({ j, l, s, reload }: { j: MuJob; l: number; s: number; reload: () => void }) {
  const sc = j.course?.ru?.lessons?.[l]?.scenes?.[s];
  const img = j.media?.img?.[`${l}-${s}`];
  const clip = sc?.live ? j.media?.clip?.[l] : null;
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const waiting = (j.redo || []).some((r) => r.l === l && r.s === s);
  if (!sc) return null;
  return (
    <div className="mu-scene">
      <div className="mu-sc-pic">{clip?.url ? <video src={clip.url} muted playsInline loop autoPlay /> : img ? <img src={img} alt="" loading="lazy" /> : <span>…</span>}{sc.live && <em>живая</em>}</div>
      <div className="mu-sc-t">
        <b>{s + 1}. {sc.cap}</b>
        <p>{sc.say}</p>
        {waiting ? <p className="tiny">Переделываю по твоим словам…</p>
          : open ? (
            <div className="mu-redo">
              <textarea rows={2} value={note} maxLength={600} placeholder="Что поменять: текст, картинку или и то и другое" onChange={(e) => setNote(e.target.value)} />
              <div className="row-btns">
                <button type="button" className="link-btn" onClick={() => setOpen(false)}>Отмена</button>
                <button type="button" className="pri-btn" disabled={busy || note.trim().length < 3} onClick={async () => { setBusy(true); await muallimRedo(j.id, l, s, note.trim()); setBusy(false); setOpen(false); reload(); }}>Переделать</button>
              </div>
            </div>
          ) : <button type="button" className="link-btn" onClick={() => setOpen(true)}>Переделать сцену</button>}
      </div>
    </div>
  );
}

function Review({ j, reload, back }: { j: MuJob; reload: () => void; back: () => void }) {
  const [l, setL] = useState(0);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [lg, setLg] = useState<'ru' | 'en'>('ru');
  const [chk, setChk] = useState(j.checked);
  useEffect(() => { setChk(j.checked); }, [j.checked]);
  const ru = j.course?.ru;
  const L = (lg === 'en' ? j.course?.en : ru)?.lessons?.[l];
  const v = j.media?.vid?.[`${lg}:${l}`];
  const act = async (a: 'publish' | 'hide' | 'off' | 'retry' | 'allow' | 'redo_lesson' | 'check', extra: Record<string, unknown> = {}) => {
    setBusy(a); setMsg('');
    const r = await muallimAct(j.id, a, extra);
    if (r.error) setMsg(errText(r)); else reload();
    setBusy('');
  };
  const faith = j.kind === 'faith';
  const [t, c] = MU_STATUS[j.status];
  return (
    <div className="mu-review">
      <button type="button" className="link-btn" onClick={back}>← Все курсы</button>
      <div className="mu-rv-h">
        <h4>{titleOf(j)}</h4>
        <span className={`mu-pill p-${c}`}>{t}</span>
      </div>
      {ru?.sub && <p className="tiny">{ru.sub}</p>}
      <p className="tiny">{faith ? 'Вера · бесплатно' : 'Навык · €1 (сейчас 0 €)'} · {ru?.lessons?.length || j.n} уроков · {minOf(j)} мин · потрачено {muUsd(j.cost)}{j.langs.includes('en') ? ' · RU + EN' : ''}</p>
      {j.status === 'fail' && <p className="bs-warn">Остановился: {j.err}. <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('retry')}>Продолжить</button></p>}
      {j.err === 'limit' && <p className="bs-warn">{j.step} <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('allow')}>Разрешить ещё $5</button></p>}
      {(j.status === 'write' || j.status === 'media' || j.status === 'new') && <p className="tiny">Сейчас: {j.step} · {j.prog}%</p>}
      {!!ru?.lessons?.length && (
        <>
          <div className="hk-tabs mu-ls">
            {ru.lessons.map((x, i) => <button key={i} type="button" aria-pressed={l === i} onClick={() => setL(i)}>Урок {i + 1}</button>)}
            {j.langs.includes('en') && <button type="button" aria-pressed={lg === 'en'} onClick={() => setLg(lg === 'en' ? 'ru' : 'en')}>{lg === 'en' ? 'RU' : 'EN'}</button>}
          </div>
          <h5 className="mu-lt">{L?.title || ru.lessons[l].title}</h5>
          {v?.url ? <video className="mu-video" src={v.url} poster={v.poster || undefined} controls playsInline preload="metadata" /> : <p className="tiny">Видео урока ещё собирается.</p>}
          {v?.yt && <p className="tiny">На канале «по ссылке»: <a href={`https://youtu.be/${v.yt}`} target="_blank" rel="noreferrer">youtu.be/{v.yt}</a></p>}
          {!!L?.sum?.length && <div className="mu-sum"><b>Главное</b><ul>{L.sum.map((x, k) => <li key={k}>{x}</li>)}</ul></div>}
          {L?.act && <p className="mu-act"><b>Задание:</b> {L.act}</p>}
          {!!L?.quiz?.length && <details className="mu-quiz"><summary>3 вопроса</summary>{L.quiz.map((q, k) => <p key={k}>{k + 1}. {q.q}<br /><span className="tiny">Ответ: {q.opts[q.a]}</span></p>)}</details>}
          {lg === 'ru' && !!ru.lessons[l].scenes?.length && (
            <details className="mu-scenes" open={j.status === 'review'}>
              <summary>Сцены урока ({ru.lessons[l].scenes!.length})</summary>
              {ru.lessons[l].scenes!.map((_, s) => <Scene key={`${l}-${s}`} j={j} l={l} s={s} reload={reload} />)}
              <button type="button" className="link-btn" disabled={!!busy} onClick={() => { if (confirm(`Переписать урок ${l + 1} целиком?`)) act('redo_lesson', { l }); }}>Переписать урок целиком</button>
            </details>
          )}
          {!!ru.src?.length && <div className="mu-srcs"><b>Источники</b><ul>{ru.src.map((x, k) => <li key={k}>{x}</li>)}</ul></div>}
        </>
      )}
      <div className="row-btns mu-acts">
        {faith && muReady(j) && <label className="mu-chk"><input type="checkbox" checked={chk} onChange={(e) => { setChk(e.target.checked); act('check', { on: e.target.checked }); }} /> Проверено (сам или имам)</label>}
        {muReady(j) && <button type="button" className="pri-btn mu-btn" disabled={!!busy || (faith && !chk)} onClick={() => act('publish')}>{busy === 'publish' ? '…' : 'Опубликовать'}</button>}
        {j.status === 'live' && <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('hide')}>Снять с сайта</button>}
        {j.status !== 'off' && <button type="button" className="link-btn" disabled={!!busy} onClick={() => { if (confirm('Убрать курс? Он пропадёт из приложения.')) act('off'); }}>Убрать</button>}
      </div>
      {msg && <p className="tiny hk-warn">{msg}</p>}
    </div>
  );
}

function Work({ s, reload }: { s: MuState; reload: () => void }) {
  const [order, setOrder] = useState<MuIdea | null | false>(false);
  const [open, setOpen] = useState<number | null>(() => { try { const x = sessionStorage.getItem('lm.muJob'); sessionStorage.removeItem('lm.muJob'); return x ? Number(x) : null; } catch { return null; } });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const j = open != null ? s.jobs.find((x) => x.id === open) : null;
  if (j) return <Review j={j} reload={reload} back={() => setOpen(null)} />;
  if (order !== false) return <Order s={s} idea={order} onDone={() => { setOrder(false); reload(); }} onCancel={() => setOrder(false)} />;
  const wait = muWaiting(s);
  const work = s.jobs.filter((x) => x.status === 'new' || x.status === 'write' || x.status === 'media' || x.status === 'fail');
  const rest = s.jobs.filter((x) => !wait.includes(x) && !work.includes(x));
  const ideas = s.st?.ideas || [];
  return (
    <>
      <button type="button" className="pri-btn big-btn mu-btn" onClick={() => setOrder(null)}>＋ Заказать курс</button>
      <p className="tiny">За неделю потрачено {muUsd(s.week)} из {muUsd(s.cfg.limit_week ?? MU_DEF.limit_week)}.</p>
      {wait.length > 0 && <><h4 className="mu-h">Ждут тебя · {wait.length}</h4>{wait.map((x) => <JobRow key={x.id} j={x} open={() => setOpen(x.id)} />)}</>}
      {work.length > 0 && <><h4 className="mu-h">Делает сейчас</h4>{work.map((x) => <JobRow key={x.id} j={x} open={() => setOpen(x.id)} />)}</>}
      <h4 className="mu-h">Темы недели</h4>
      {ideas.length ? ideas.map((x, k) => (
        <div key={k} className="mu-idea"><span><b>{x.t}</b><br /><span className="tiny">{x.why} · {x.kind === 'faith' ? 'вера' : 'навык'}</span></span><button type="button" className="link-btn" onClick={() => setOrder(x)}>Заказать</button></div>
      )) : <p className="tiny">Идеи приходят {s.cfg.ideas === 'day' ? 'каждый день' : s.cfg.ideas === 'off' ? 'только по кнопке' : 'по понедельникам'} в 09:00.</p>}
      <button type="button" className="link-btn" disabled={busy} onClick={async () => { setBusy(true); setMsg(''); const r = await muallimIdeas(); if (r.error) setMsg(errText(r)); else reload(); setBusy(false); }}>{busy ? 'Думаю…' : 'Предложи 3 темы сейчас'}</button>
      {msg && <p className="tiny hk-warn">{msg}</p>}
      {rest.length > 0 && <><h4 className="mu-h">Все курсы</h4>{rest.map((x) => <JobRow key={x.id} j={x} open={() => setOpen(x.id)} />)}</>}
    </>
  );
}

export function AdminMuallim({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<MuState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'work' | 'ask'>('work');
  const reload = () => { muallimLoad().then((x) => { if (x) { setS(x); setErr(''); } else setErr('net'); }).catch(() => setErr('net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // while a course is being made, look again every 20 seconds
  useEffect(() => {
    if (!s?.jobs?.some((j) => j.status === 'new' || j.status === 'write' || j.status === 'media' || (j.redo || []).length)) return;
    const t = setInterval(() => muallimLoad().then((x) => x && setS(x)).catch(() => {}), 20000);
    return () => clearInterval(t);
  }, [s]);
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (s.nosql) return <p className="tiny hk-warn">Муаллиму нужна своя таблица: запусти supabase/muallim.sql в Supabase.</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const w = muWaiting(s).length;
  return (
    <div className="kh-room mu-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'work'} onClick={() => setView('work')}>Курсы{w ? ` · ${w}` : ''}</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
      </div>
      {s.cfg.off && <p className="tiny">⏸ На паузе: новые курсы не делает.</p>}
      {view === 'work' && <Work s={s} reload={reload} />}
      {view === 'ask' && <AgentAsk agent="muallim" />}
    </div>
  );
}

/** The rows of «Правила» (OwnerHQ Rules). */
export function muallimRules(c: MuCfg, set: (p: MuCfg) => Promise<unknown>) {
  const num = (v: string) => Number(v);
  return [
    { label: 'Публикация курса', fixed: 'Всегда спрашивать: курс выходит только после твоего «Опубликовать»' },
    { label: 'Курс о вере', fixed: 'Только по проверенным источникам и после твоего «Проверено»' },
    { label: 'Лимит одного курса', value: String(c.limit_course ?? MU_DEF.limit_course), opts: [['6', '$6'], ['10', '$10'], ['15', '$15'], ['25', '$25']] as [string, string][], set: async (v: string) => { await set({ limit_course: num(v) }); }, note: 'Дальше он останавливается и спрашивает «Разрешить ещё $5».' },
    { label: 'Лимит в неделю', value: String(c.limit_week ?? MU_DEF.limit_week), opts: [['20', '$20'], ['40', '$40'], ['80', '$80']] as [string, string][], set: async (v: string) => { await set({ limit_week: num(v) }); } },
    { label: 'Темы недели', value: c.ideas ?? MU_DEF.ideas, opts: [['mon', 'По понедельникам'], ['day', 'Каждый день'], ['off', 'Только по кнопке']] as [string, string][], set: async (v: string) => { await set({ ideas: v as MuCfg['ideas'] }); } },
    { label: 'Видео на YouTube «по ссылке»', value: c.yt === false ? 'no' : 'yes', opts: [['yes', 'Да, если канал подключён у Сафира'], ['no', 'Нет, только в приложении']] as [string, string][], set: async (v: string) => { await set({ yt: v === 'yes' }); } },
  ];
}
