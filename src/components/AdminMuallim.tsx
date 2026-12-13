import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import {
  MU_DEF, MU_DM_DEF, MU_STATUS, muallimAct, muallimCfg, muallimIdeas, muallimIdeasSeen, muallimLoad, muallimOrder, muallimRedo, muallimSources, muallimYtAct, muallimYtBatch,
  muDur, muEst, muIdeasNew, muNum, muReady, muUsd, muWaiting, muYtReady,
  type MuCfg, type MuIdea, type MuJob, type MuSources, type MuState, type MuYtItem,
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
  const out: Card[] = muWaiting(s).slice(0, 6).map((j) => ({ key: `mu${j.id}`, tag: ['курс', 'q'] as [string, string], rank: 5, node: <ReadyCard j={j} reload={reload} /> }));
  const yt = muYtReady(s);
  if (yt.length) out.push({ key: `muyt${s.st.ytb?.id}`, tag: ['курсы', 'q'], rank: 5, node: <YtCard s={s} n={yt.length} /> });
  if (muIdeasNew(s)) out.push({ key: `muid${s.st.ideas_at}`, tag: ['идеи', 'idea'], rank: 7, node: <IdeasCard s={s} reload={reload} /> });
  return out;
}
const goRoom = (k?: string) => { try { if (k) sessionStorage.setItem('lm.muView', k); } catch { /* */ } location.assign('/app/?go=muallim'); };
const SRC_NAME: Record<string, string> = { g: 'Google', b: 'Bing', site: 'Наш сайт', sug: 'Подсказки' };
const kindLabel = (k: string) => (k === 'faith' ? 'Вера · бесплатно' : 'Навык · €1');

/** «Решить»: the 3 best ideas of the week by demand. */
function IdeasCard({ s, reload }: { s: MuState; reload: () => void }) {
  const ideas = (s.st.ideas || []).slice(0, 3);
  return (
    <div className="mu-ready">
      <p><b>Муаллим · идеи недели</b><br />Люди сейчас больше всего ищут:</p>
      {ideas.map((x, k) => <div key={k} className="mu-dr"><span>{x.t} · {x.kind === 'faith' ? 'вера' : '€1'}</span><em>{x.vol ? muNum(x.vol) : '—'}</em></div>)}
      <div className="row-btns">
        <button type="button" className="pri-btn" onClick={() => { try { sessionStorage.setItem('lm.muIdea', '0'); } catch { /* */ } muallimIdeasSeen().finally(() => goRoom('order')); }}>Заказать первый</button>
        <button type="button" className="link-btn" onClick={() => muallimIdeasSeen().finally(() => goRoom('ideas'))}>Открыть все</button>
        <button type="button" className="link-btn" onClick={() => muallimIdeasSeen().then(reload)}>Не сейчас</button>
      </div>
      <p className="tiny">Курсы «Вера» после сборки ты проверяешь сам, как сейчас.</p>
    </div>
  );
}
/** «Решить»: a batch of free YouTube courses waits for «Проверено» and «Опубликовать». */
function YtCard({ s, n }: { s: MuState; n: number }) {
  return (
    <div className="mu-ready">
      <p><b>Муаллим собрал {n} бесплатных курсов из YouTube</b><br /><span className="tiny">{(s.st.ytb?.items || []).filter((x) => x.st === 'ready').slice(0, 3).map((x) => `«${x.title}»`).join(', ')}{n > 3 ? '…' : ''}</span></p>
      <div className="row-btns"><button type="button" className="pri-btn" onClick={() => goRoom('ytb')}>Проверить и опубликовать</button></div>
    </div>
  );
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
  const [n, setN] = useState(idea?.n || 6);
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
  const [order, setOrder] = useState<MuIdea | null | false>(() => {
    try {
      const v = sessionStorage.getItem('lm.muView'), k = sessionStorage.getItem('lm.muIdea');
      if (v === 'order') { sessionStorage.removeItem('lm.muView'); sessionStorage.removeItem('lm.muIdea'); return s.st?.ideas?.[Number(k) || 0] ?? null; }
    } catch { /* */ }
    return false;
  });
  const [open, setOpen] = useState<number | null>(() => { try { const x = sessionStorage.getItem('lm.muJob'); sessionStorage.removeItem('lm.muJob'); return x ? Number(x) : null; } catch { return null; } });
  const [pane, setPane] = useState<'' | 'ideas' | 'ytb' | 'ytnew'>(() => { try { const v = sessionStorage.getItem('lm.muView'); sessionStorage.removeItem('lm.muView'); return v === 'ideas' || v === 'ytb' ? v : ''; } catch { return ''; } });
  const [idea, setIdea] = useState<MuIdea | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const j = open != null ? s.jobs.find((x) => x.id === open) : null;
  if (j) return <Review j={j} reload={reload} back={() => setOpen(null)} />;
  if (order !== false) return <Order s={s} idea={order} onDone={() => { setOrder(false); setIdea(null); reload(); }} onCancel={() => setOrder(false)} />;
  if (idea) return <IdeaView x={idea} back={() => setIdea(null)} order={() => setOrder(idea)} />;
  if (pane === 'ytnew') return <YtNew s={s} reload={reload} back={() => setPane('')} done={() => setPane('ytb')} />;
  if (pane === 'ytb' && s.st?.ytb) return <YtBatch s={s} reload={reload} back={() => setPane('')} again={() => setPane('ytnew')} />;
  const wait = muWaiting(s);
  const work = s.jobs.filter((x) => x.status === 'new' || x.status === 'write' || x.status === 'media' || x.status === 'fail');
  const rest = s.jobs.filter((x) => !wait.includes(x) && !work.includes(x));
  const ideas = s.st?.ideas || [];
  const dm = s.st?.dm;
  const ytb = s.st?.ytb;
  const showAll = pane === 'ideas';
  const sched = s.cfg.ideas === 'day' ? 'каждый день' : s.cfg.ideas === 'twice' ? 'в пн и чт' : s.cfg.ideas === 'off' ? 'только по кнопке' : 'по понедельникам';
  return (
    <>
      <button type="button" className="pri-btn big-btn mu-btn" onClick={() => setOrder(null)}>＋ Заказать курс</button>
      <p className="tiny">За неделю потрачено {muUsd(s.week)} из {muUsd(s.cfg.limit_week ?? MU_DEF.limit_week)}.</p>
      {wait.length > 0 && <><h4 className="mu-h">Ждут тебя · {wait.length}</h4>{wait.map((x) => <JobRow key={x.id} j={x} open={() => setOpen(x.id)} />)}</>}
      {work.length > 0 && <><h4 className="mu-h">Делает сейчас</h4>{work.map((x) => <JobRow key={x.id} j={x} open={() => setOpen(x.id)} />)}</>}
      <h4 className="mu-h">Идеи недели · что ищут</h4>
      {dm && <div className="mu-plq">{when(dm.at)} · смотрел <b>{dm.src.length ? dm.src.map((x) => ({ google: 'Google', bing: 'Bing', site: 'наш сайт', sug: 'подсказки' } as Record<string, string>)[x] || x).join(', ') : 'только идеи Claude'}</b> · {dm.n} запросов · {muUsd(dm.usd)}{dm.note ? ` · ${dm.note}` : ''}</div>}
      {ideas.length ? (showAll ? ideas : ideas.slice(0, 4)).map((x, k) => (
        <button type="button" key={k} className="mu-idea2" onClick={() => setIdea(x)}>
          <span className="mu-idea2-h"><b>{x.t}</b>{x.vol ? <em>{muNum(x.vol)}</em> : null}</span>
          <small>{x.vol ? <>в месяц{x.ru ? ` · RU ${muNum(x.ru)}` : ''}{x.en ? ` · EN ${muNum(x.en)}` : ''}{x.tr ? ` · TR ${muNum(x.tr)}` : ''}{x.trend === 0 ? ' · ровно' : x.trend != null ? <> · <span className={x.trend > 0 ? 'mu-up' : 'mu-dn'}>{x.trend > 0 ? '↑' : '↓'} {Math.abs(x.trend)}%</span></> : null}</> : x.why}</small>
          <span><i className={`mu-tg ${x.kind === 'faith' ? 'g' : 'y'}`}>{kindLabel(x.kind)}</i><i className="mu-tg">{x.have || 'курса нет'}</i></span>
        </button>
      )) : <p className="tiny">Идеи приходят {sched} в 09:00.</p>}
      {ideas.length > 4 && !showAll && <button type="button" className="link-btn" onClick={() => setPane('ideas')}>Все идеи · {ideas.length}</button>}
      {ideas[0] && <button type="button" className="pri-btn mu-btn" onClick={() => setOrder(ideas[0])}>Заказать «{ideas[0].t}»</button>}
      <button type="button" className="link-btn" disabled={busy} onClick={async () => { setBusy(true); setMsg(''); const r = await muallimIdeas(); if (r.error) setMsg(errText(r)); else reload(); setBusy(false); }}>{busy ? 'Ищу, что ищут люди… (около минуты)' : 'Найти идеи сейчас'}</button>
      {msg && <p className="tiny hk-warn">{msg}</p>}
      <h4 className="mu-h">Бесплатные из YouTube</h4>
      {ytb?.status === 'work' ? <p className="tiny">Собираю пачку: {ytb.items.length} из {ytb.want} готово. Пара минут.</p>
        : ytb ? <button type="button" className="mu-idea2" onClick={() => setPane('ytb')}><span className="mu-idea2-h"><b>Последняя пачка: {ytb.items.length} курсов</b></span><small>{ytb.items.filter((x) => x.st === 'live').length} на сайте · {ytb.items.filter((x) => x.st === 'ready').length} ждут тебя · {when(ytb.done_at || ytb.at)}</small></button> : null}
      <button type="button" className="link-btn" disabled={ytb?.status === 'work'} onClick={() => setPane('ytnew')}>Собрать бесплатные из YouTube</button>
      {rest.length > 0 && <><h4 className="mu-h">Все курсы</h4>{rest.map((x) => <JobRow key={x.id} j={x} open={() => setOpen(x.id)} />)}</>}
    </>
  );
}

/** One idea: the real queries, where they come from, the countries, the advice. */
function IdeaView({ x, back, order }: { x: MuIdea; back: () => void; order: () => void }) {
  return (
    <div className="mu-pane">
      <button type="button" className="link-btn" onClick={back}>‹ Идеи недели</button>
      <h3 className="mu-t">{x.t}</h3>
      <div className="mu-meta">{x.vol ? <span>{muNum(x.vol)} в месяц</span> : null}{x.trend === 0 ? <span>ровно</span> : x.trend != null && <span className={x.trend > 0 ? 'mu-up' : 'mu-dn'}>{x.trend > 0 ? '↑' : '↓'} {Math.abs(x.trend)}%</span>}{x.comp && <span>конкуренция {x.comp}</span>}<span>{kindLabel(x.kind)}</span></div>
      {x.q?.length ? <><h4 className="mu-h">Запросы людей</h4>{x.q.map((q, k) => <div key={k} className="mu-kw"><i>{SRC_NAME[q.s] || q.s}</i><span>{q.q}</span><em>{muNum(q.v)}{q.s === 'site' ? ' пок.' : ''}</em></div>)}</> : <p className="tiny">{x.why}</p>}
      {x.geo?.length ? <><h4 className="mu-h">Где ищут больше всего</h4><div className="mu-chips">{x.geo.map((g, k) => <span key={k} className={k === 0 ? 'on' : ''}>{g.c} · {muNum(g.v)}</span>)}</div></> : null}
      <div className="mu-advice">Совет Муаллима: {x.why}{x.n ? ` ${x.n} уроков.` : ''}{x.src ? ` Источник: ${x.src}.` : ''}{x.have ? ` У нас: ${x.have}.` : ''}</div>
      <p className="tiny">Число в месяц: Google по всему миру на этом языке (данных по России у Google нет), Bing по США, наш сайт: показы в поиске.</p>
      <button type="button" className="pri-btn big-btn mu-btn" onClick={order}>Заказать этот курс</button>
      <button type="button" className="link-btn" onClick={back}>Не сейчас</button>
    </div>
  );
}

/** «Собрать бесплатные из YouTube»: topics, how many, the channels we trust. */
function YtNew({ s, reload, back, done }: { s: MuState; reload: () => void; back: () => void; done: () => void }) {
  const o = s.cfg.ytb || {};
  const ideas = (s.st?.ideas || []).filter((x) => x.kind === 'faith').concat((s.st?.ideas || []).filter((x) => x.kind !== 'faith'));
  const [pick, setPick] = useState<string[]>([]);
  const [own, setOwn] = useState('');
  const [n, setN] = useState(o.n ?? 10);
  const [langs, setLangs] = useState<string[]>(o.langs ?? ['ru', 'en']);
  const [len, setLen] = useState(`${o.min ?? 3}-${o.max ?? 20}`);
  const [known, setKnown] = useState(o.known !== false);
  const [ch, setCh] = useState((s.cfg.yt_ch || []).join(', '));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const toggle = (t: string) => setPick((p) => (p.includes(t) ? p.filter((x) => x !== t) : [...p, t]));
  const topics = [...pick.map((t) => { const i = ideas.find((x) => x.t === t); return { t, t_en: i?.t_en }; }), ...own.split(/\n|;/).map((t) => ({ t: t.trim() })).filter((x) => x.t.length >= 3)];
  return (
    <div className="mu-pane">
      <button type="button" className="link-btn" onClick={back}>‹ Курсы</button>
      <h3 className="mu-t">Собрать бесплатные из YouTube</h3>
      <p className="tiny">Муаллим ищет готовые плейлисты известных учёных и каналов, пишет описание, «Что ты унесёшь» и 3 вопроса к урокам. Видео не копируем: официальный плеер YouTube и имя автора. Публикуешь ты.</p>
      <h4 className="mu-h">Темы {topics.length ? `· выбрано ${topics.length}` : ''}</h4>
      <p className="tiny">{topics.length ? 'Нажми ещё раз, чтобы убрать тему.' : 'Нажми на тему, чтобы выбрать (станет тёмной с ✓), или впиши свою ниже.'}</p>
      <div className="mu-chips">{ideas.map((x) => <button type="button" key={x.t} className={pick.includes(x.t) ? 'on' : ''} onClick={() => toggle(x.t)}>{pick.includes(x.t) ? '✓ ' : '+ '}{x.t}</button>)}</div>
      <textarea className="mu-in" rows={2} value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Свои темы, каждая с новой строки (например: Сира для детей)" />
      <h4 className="mu-h">Сколько и какие</h4>
      <label className="mu-line"><span>Курсов за раз</span><select value={n} onChange={(e) => setN(Number(e.target.value))}>{[5, 10, 15, 20].map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
      <label className="mu-line"><span>Языки</span><select value={langs.join(',')} onChange={(e) => setLangs(e.target.value.split(','))}><option value="ru,en">RU + EN</option><option value="ru">Только RU</option><option value="en">Только EN</option></select></label>
      <label className="mu-line"><span>Длина плейлиста</span><select value={len} onChange={(e) => setLen(e.target.value)}><option value="3-10">3–10 видео</option><option value="3-20">3–20 видео</option><option value="5-40">5–40 видео</option></select></label>
      <label className="mu-line"><span>Только проверенные каналы</span><input type="checkbox" checked={known} onChange={(e) => setKnown(e.target.checked)} /></label>
      <textarea className="mu-in" rows={3} value={ch} onChange={(e) => setCh(e.target.value)} placeholder="Проверенные каналы через запятую" />
      <button type="button" className="pri-btn big-btn mu-btn" disabled={busy || !topics.length} onClick={async () => {
        setBusy(true); setMsg('');
        const list = ch.split(',').map((x) => x.trim()).filter(Boolean);
        if (list.join(',') !== (s.cfg.yt_ch || []).join(',')) await muallimCfg({ yt_ch: list });
        const [min, max] = len.split('-').map(Number);
        const r = await muallimYtBatch(topics, { n, langs, min, max, known });
        if (r.error) setMsg(errText(r)); else { reload(); done(); }
        setBusy(false);
      }}>{busy ? 'Ставлю в работу…' : !topics.length ? 'Сначала выбери тему' : `Собрать ${n} курсов · ≈${muUsd(n * 0.03)}`}</button>
      {msg && <p className="tiny hk-warn">{msg}</p>}
      <p className="tiny">Пачка придёт в «Решить» через несколько минут.</p>
    </div>
  );
}

/** The batch: watch, «Проверено», publish the checked ones, take away the rest. */
function YtBatch({ s, reload, back, again }: { s: MuState; reload: () => void; back: () => void; again: () => void }) {
  const b = s.st.ytb!;
  const [items, setItems] = useState<MuYtItem[]>(b.items);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { setItems(b.items); }, [b.items]);
  const act = async (a: 'yt_check' | 'yt_publish' | 'yt_off', yts: string[], extra: Record<string, unknown> = {}) => {
    setBusy(a + yts.join()); setMsg('');
    if (a === 'yt_check') setItems((p) => p.map((x) => (yts.includes(x.yt) ? { ...x, checked: Boolean(extra.on) } : x)));
    const r = await muallimYtAct(a, yts, extra);
    if (r.error) { setMsg(errText(r)); setItems(b.items); } else { setItems(r.items); reload(); }
    setBusy('');
  };
  const ready = items.filter((x) => x.st === 'ready');
  const checked = ready.filter((x) => x.checked);
  return (
    <div className="mu-pane">
      <button type="button" className="link-btn" onClick={back}>‹ Курсы</button>
      <h3 className="mu-t">{items.length} бесплатных курсов</h3>
      {b.status === 'work' ? <div className="mu-plq">Собираю: {items.length} из {b.want}…</div> : <div className="mu-plq">Собрано из YouTube · курсы о вере выходят после «Проверено»</div>}
      {items.map((x) => (
        <div key={x.yt} className={`mu-yt${x.st === 'off' ? ' off' : ''}`}>
          <div className="mu-idea2-h"><b>{x.title}</b><i className="mu-tg g">{x.lang.toUpperCase()}</i></div>
          <small>{x.channel} · {x.count} видео · {muDur(x.sec)} · {x.kind === 'faith' ? 'вера' : 'навык'}{x.st === 'live' ? ' · на сайте' : x.st === 'off' ? ' · убран' : ''}</small>
          {x.st !== 'off' && <div className="row-btns">
            <a className="link-btn" href={`https://www.youtube.com/playlist?list=${x.yt}`} target="_blank" rel="noreferrer">Смотреть</a>
            {x.st === 'ready' && <label className="mu-chk"><input type="checkbox" checked={x.checked} disabled={!!busy} onChange={(e) => act('yt_check', [x.yt], { on: e.target.checked })} /> Проверено</label>}
            {x.st === 'ready' && <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('yt_off', [x.yt])}>Убрать</button>}
            {x.st === 'live' && <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('yt_off', [x.yt])}>Снять с сайта</button>}
          </div>}
        </div>
      ))}
      {b.skipped?.length ? <p className="tiny">Не нашёл: {b.skipped.map((x) => `${x.t} (${x.why})`).join('; ')}</p> : null}
      {ready.length > 0 && <button type="button" className="pri-btn big-btn mu-btn" disabled={!checked.length || !!busy} onClick={() => act('yt_publish', checked.map((x) => x.yt))}>Опубликовать проверенные ({checked.length})</button>}
      {ready.length > checked.length && <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('yt_off', ready.filter((x) => !x.checked).map((x) => x.yt))}>Убрать непроверенные</button>}
      {msg && <p className="tiny hk-warn">{msg}</p>}
      <button type="button" className="link-btn" onClick={again}>Собрать ещё</button>
    </div>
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
    if (!s?.jobs?.some((j) => j.status === 'new' || j.status === 'write' || j.status === 'media' || (j.redo || []).length) && s?.st?.ytb?.status !== 'work') return;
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
    { label: 'Идеи недели', value: c.ideas === 'day' ? 'twice' : (c.ideas ?? MU_DEF.ideas), opts: [['mon', 'Пн утром'], ['twice', '2 раза в неделю'], ['off', 'Вручную']] as [string, string][], set: async (v: string) => { await set({ ideas: v as MuCfg['ideas'] }); } },
    ...dmRules(c, set),
    { label: 'Видео на YouTube «по ссылке»', value: c.yt === false ? 'no' : 'yes', opts: [['yes', 'Да, если канал подключён у Сафира'], ['no', 'Нет, только в приложении']] as [string, string][], set: async (v: string) => { await set({ yt: v === 'yes' }); } },
  ];
}

/** «Где искать спрос» (api/_muallim_demand.js). */
function dmRules(c: MuCfg, set: (p: MuCfg) => Promise<unknown>) {
  const d = { ...MU_DM_DEF, ...(c.dm || {}) };
  const yn: [string, string][] = [['yes', 'Да'], ['no', 'Нет']];
  const on = (k: 'g' | 'bing' | 'site' | 'sug', label: string, note: string) => ({ label, value: d[k] ? 'yes' : 'no', opts: yn, set: async (v: string) => { await set({ dm: { [k]: v === 'yes' } }); }, note });
  return [
    on('g', 'Спрос в Google', 'Запросы и число в месяц, ≈$0.06 за язык и страну.'),
    on('bing', 'Спрос в Bing', 'Только 10 лучших тем, английский, ≈$0.09.'),
    on('site', 'Что ищут перед нашим сайтом', 'Search Console и Bing Webmaster у Рашида, бесплатно.'),
    on('sug', 'Подсказки поиска', 'Что дописывает Google, почти бесплатно.'),
    { label: 'Языки поиска', value: d.langs.join(','), opts: [['ru,en', 'Русский + English'], ['ru', 'Русский'], ['en', 'English'], ['ru,en,tr', '+ Türkçe']] as [string, string][], set: async (v: string) => { await set({ dm: { langs: v.split(',') } }); } },
    { label: 'Страны', value: d.geo, opts: [['world', 'Мир'], ['us', 'США'], ['ru', 'СНГ'], ['eu', 'Европа']] as [string, string][], set: async (v: string) => { await set({ dm: { geo: v as 'world' } }); }, note: 'У Google нет данных по России: русский считаю по всему миру, плюс Казахстан и другие страны.' },
    { label: 'Лимит поиска в неделю', value: String(d.limit), opts: [['1', '$1'], ['2', '$2'], ['5', '$5']] as [string, string][], set: async (v: string) => { await set({ dm: { limit: Number(v) } }); } },
    { label: 'Темы', fixed: 'Только халяль: без музыки, процентов, знакомств без вали, политики и споров мазхабов' },
  ];
}
