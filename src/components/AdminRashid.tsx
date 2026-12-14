// «Штаб» → Рашид · SEO и GEO (07.12.2026, mockup /mnt/project-files/rashid approved).
// Hire; «Сегодня» (new addresses by section: in Google or not, why, a Search Console link to ask for indexing; the numbers
// of the week; his advice); «Запросы» (Search Console queries, «почти в топ-10», places in Google from Treg); «ИИ-поиск»
// (do ChatGPT, Perplexity, Google AI and Claude name us); «Статьи» (his review of the blog articles of «SEO Geo»);
// «Навыки» (the base, the owner's rules, his proposals); «Отчёт» (the week, steps for the team, «Спросить Рашида»);
// «Настройки». Data: src/rashid.ts, server: api/_rashid.js. He never changes the site, the base or an article himself.
import { useEffect, useRef, useState } from 'react';
import { AskBlock } from './TaskAsk';
import { tkAsking } from '../teamTasks';
import { hush, listen, sttAvailable, type Listening } from '../speech';
import { RashidNews } from './RashidNews';
import { TeamFace } from './TeamFace';
import { FIX_FLOW, RashidCheck, blogFix, loadBlog, type Art } from './AdminBlogReview';
import { rashidAccept } from '../rashidAccept';
import { RashidInbox, TaskAnswer, TaskOffer } from './RashidInbox';
import { BASE, DEFAULT_QS, DEFAULT_TRACK, ENGINES, LOC, SEC } from '../rashidBase';
import { AiWork } from './Prog';
import {
  RS_DAT, RS_ST, RS_TO, RS_WHERE, rsFrom, rashidCfgSet, rashidLoad, rashidOp, rsPropsNew, rsReviews, rsTasksAdd, rsTasksAnswer, rsTasksFor, rsTasksNew, rsTasksPatch, scInspect,
  type RashidState, type RsAdvice, type RsBing, type RsYandex, type RsCfg, type RsProp, type RsQuery, type RsSec, type RsTask, type RsTo, type RsUrl, type RsReview,
} from '../rashid';

const TZ = 'Europe/Amsterdam';
const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dm = (s: string) => new Date(s.length === 10 ? `${s}T12:00:00Z` : s).toLocaleDateString('ru-RU', { timeZone: TZ, day: 'numeric', month: 'short' });
const ago = (iso?: string | null) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (m < 60) return `${Math.max(1, m)} мин назад`;
  if (m < 24 * 60) return `${Math.round(m / 60)} ч назад`;
  const d = Math.round(m / 1440);
  return d === 1 ? 'вчера' : `${d} дн назад`;
};
const nf = (n: number | null | undefined) => Number(n || 0).toLocaleString('ru-RU');
const pct = (a: number, b: number) => (b ? `${a >= b ? '+' : '−'}${Math.abs(Math.round(((a - b) / b) * 100))}%` : '');
const path = (u: string) => u.replace(/^https:\/\/living-muslim\.app/, '') || '/';
const SECS: RsSec[] = ['news', 'blog', 'cities', 'pages', 'quran'];
const isRu = (q: string) => /[а-яё]/i.test(q);
const uid = () => Math.random().toString(36).slice(2, 9);

function useMic(set: (f: (x: string) => string) => void) {
  const mic = useRef<Listening | null>(null);
  const [rec, setRec] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => () => mic.current?.abort(), []);
  const start = (before: string) => {
    if (rec) { mic.current?.stop(); return; }
    setErr(''); hush();
    if (!sttAvailable()) { setErr('Здесь запись голоса не работает. Нажми микрофон на клавиатуре телефона.'); return; }
    const l = listen('ru-RU', (t) => set(() => (before ? `${before} ${t}` : t)), (t0, e) => {
      mic.current = null; setRec(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') { setErr('Нет доступа к микрофону. Разреши его в настройках браузера.'); return; }
      if (t0) set(() => (before ? `${before} ${t0}` : t0).trim());
    });
    if (!l) { setErr('Не получилось включить микрофон.'); return; }
    mic.current = l; setRec(true);
  };
  return { rec, err, start };
}

function ToChip({ to }: { to: RsTo }) {
  return <span className={`rsd-to t-${to}`}>{to === 'blog' ? '📝 ' : ''}{RS_TO[to] ?? to}</span>;
}

const sentTo = (to: RsTo) => RS_DAT[to] ?? to;

function Advice({ s, x, from, reload }: { s: RashidState; x: RsAdvice | { to: RsTo; t: string; why?: string; url?: string }; from: string; reload: () => void }) {
  const [sent, setSent] = useState(() => (s.tasks?.list || []).some((y) => y.t === x.t));
  return (
    <div className="rsd-adv">
      <p><ToChip to={x.to} /> {x.t}</p>
      {x.why && <small>{x.why}</small>}
      {x.url && <small><a href={x.url.startsWith('http') ? x.url : `https://living-muslim.app${x.url}`} target="_blank" rel="noopener noreferrer">{path(x.url)}</a></small>}
      <div className="kt-acts">
        {sent ? <span className="tiny">✓ Ушло {sentTo(x.to)}</span> : <button type="button" className="p" onClick={async () => { try { rsTasksAnswer(await rsTasksAdd([x], from), reload); setSent(true); reload(); } catch { alert('Не сохранилось.'); } }}>Отправить: {RS_TO[x.to] ?? x.to}</button>}
      </div>
    </div>
  );
}

/** «Отправить всем»: every advice of a list goes as a task to the one it is for. */
function SendAll({ s, xs, from, reload }: { s: RashidState; xs: { to: RsTo; t: string; why?: string }[]; from: string; reload: () => void }) {
  const left = xs.filter((x) => !(s.tasks?.list || []).some((y) => y.t === x.t));
  if (left.length < 2) return null;
  return <button type="button" className="pri-btn big-btn rsd-btn" onClick={async () => { try { rsTasksAnswer(await rsTasksAdd(left, from), reload); } catch { alert('Не сохранилось.'); } reload(); }}>Отправить всем ({left.length})</button>;
}

function Spark({ pts }: { pts: { d: string; impr: number; clicks: number }[] }) {
  if (pts.length < 2) return null;
  const top = Math.max(1, ...pts.map((p) => p.impr));
  return (
    <div className="rsd-spark" aria-label="Показы за 14 дней">
      {pts.map((p) => <i key={p.d} title={`${dm(p.d)}: показов ${p.impr}, кликов ${p.clicks}`} style={{ height: `${Math.max(4, (p.impr / top) * 52)}px` }} />)}
    </div>
  );
}

const G_LABEL: Record<RsUrl['google'], [string, string]> = { yes: ['в Google', 'ok'], no: ['не взят', 'bad'], err: ['ошибка проверки', 'wait'], '': ['ждём', 'wait'] };

function SecBox({ sec, list }: { sec: RsSec; list: RsUrl[] }) {
  const [open, setOpen] = useState(false);
  const yes = list.filter((u) => u.google === 'yes').length;
  const no = list.filter((u) => u.google === 'no');
  const shown = open ? list.slice(0, 60) : [...no, ...list.filter((u) => u.google !== 'no')].slice(0, 3);
  return (
    <div className="rsd-sec">
      <button type="button" className="rsd-sec-h" onClick={() => setOpen((v) => !v)}>
        <b>{SEC[sec]} · {list.length}</b>
        <span>{yes ? <i className="rsd-g ok">{yes} в Google</i> : null}{no.length ? <i className="rsd-g bad">{no.length} не взято</i> : null}{list.length - yes - no.length > 0 ? <i className="rsd-g wait">{list.length - yes - no.length} ждём</i> : null}</span>
      </button>
      {shown.map((u) => (
        <div key={u.url} className="rsd-url">
          <a href={u.url} target="_blank" rel="noopener noreferrer">{path(u.url)}</a>
          <i className={`rsd-g ${G_LABEL[u.google][1]}`}>{G_LABEL[u.google][0]}</i>
          {u.google === 'no' && <small>{u.note || 'Google знает адрес, но пока не добавил.'} <a href={scInspect(u.url)} target="_blank" rel="noopener noreferrer">Запросить индексацию ›</a></small>}
          {u.google === '' && <small>{u.sent ? 'отправил в IndexNow' : 'новый'} · {ago(u.first_seen)}</small>}
        </div>
      ))}
      {list.length > 3 && <button type="button" className="link-btn" onClick={() => setOpen((v) => !v)}>{open ? 'Свернуть' : `Все ${list.length}`}</button>}
    </div>
  );
}

const BING_HOME = 'https://www.bing.com/webmasters/home?siteUrl=https://living-muslim.app/';
function BingBox({ b, run, busy }: { b?: RsBing | null; run: (w: string) => void; busy: string }) {
  if (!b) return <p className="tiny">Bing: цифры появятся после утреннего разбора (07:45). <button type="button" className="link-btn" disabled={!!busy} onClick={() => run('day')}>{busy === 'day' ? 'Разбираю…' : 'Разобрать сейчас'}</button> · <a href={BING_HOME} target="_blank" rel="noopener noreferrer">Bing Webmaster ›</a></p>;
  return (
    <>
      <div className="hq-sec"><span>Bing</span><i>данные до {dm(b.until)} · <a href={BING_HOME} target="_blank" rel="noopener noreferrer">открыть ›</a></i></div>
      <div className="kh-kv">
        <div><b>{nf(b.week.impr)}</b>показов, 7 дн.<small className="rsd-d">{pct(b.week.impr, b.prev.impr)}</small></div>
        <div><b>{nf(b.week.clicks)}</b>кликов, 7 дн.<small className="rsd-d">{pct(b.week.clicks, b.prev.clicks)}</small></div>
        <div><b>{b.index == null ? '—' : nf(b.index)}</b>в индексе Bing</div>
      </div>
      {b.issues.length > 0 && <p className="tiny">Ошибки сканирования в Bing: {b.issues.length}. {b.issues.slice(0, 3).map((x) => `${x.url} (${x.code || x.issues.join(', ')})`).join(' · ')}</p>}
      <p className="tiny">Цитаты в Copilot Bing пока не отдаёт роботам: смотри <a href="https://www.bing.com/webmasters/aiperformance?siteUrl=https://living-muslim.app/" target="_blank" rel="noopener noreferrer">AI Performance ›</a></p>
      {b.errors.length > 0 && <p className="tiny">Bing ответил не на всё: {b.errors[0]}</p>}
    </>
  );
}

const YA_HOME = 'https://webmaster.yandex.ru/site/https:living-muslim.app:443/dashboard/';
function YandexBox({ y, err: e, run, busy }: { y?: RsYandex; err?: string; run: (w: string) => void; busy: string }) {
  const btn = <button type="button" className="link-btn" disabled={!!busy} onClick={() => run('yandex')}>{busy === 'yandex' ? 'Смотрю…' : 'Проверить сейчас'}</button>;
  if (!y) return <p className="tiny">Яндекс: Рашид смотрит каждый день в 07:35. {e ? `Ошибка: ${e}. ` : ''}{btn} · <a href={YA_HOME} target="_blank" rel="noopener noreferrer">Вебмастер ›</a></p>;
  const sm = (y.sitemaps || []);
  return (
    <>
      <div className="hq-sec"><span>Яндекс</span><i>{dm(y.at.slice(0, 10))} {hm(y.at)} · <a href={YA_HOME} target="_blank" rel="noopener noreferrer">открыть ›</a></i></div>
      <div className="kh-kv">
        <div><b>{y.searchable == null ? '—' : nf(y.searchable)}</b>страниц в поиске</div>
        <div><b>{y.excluded == null ? '—' : nf(y.excluded)}</b>исключено</div>
        <div><b>{y.sent.length}</b>на переобход сегодня{y.quota ? <small> из {y.quota.daily}</small> : null}</div>
      </div>
      {sm.length > 0 && <p className="tiny">Карты сайта: {sm.map((x) => `${x.url.replace('https://living-muslim.app', '')} — ${x.st}`).join(' · ')}{sm.some((x) => x.st === 'не дал') ? '. Яндекс пока не даёт добавить, Рашид пробует каждый день.' : ''}</p>}
      {(y.problems || []).length > 0 && <p className="tiny">Проблемы в Яндексе: {y.problems!.map((x) => x.code).join(', ')}</p>}
      {y.errors.length > 0 && (y.errors.some((x) => /HOST_NOT_LOADED/.test(x))
        ? <p className="tiny">Сводка и карты сайта сейчас недоступны из-за сбоя у самого Яндекса (HOST_NOT_LOADED), это не наша ошибка: сайт заведён правильно, переобход работает. Ничего пересоздавать не нужно.</p>
        : <p className="tiny">Яндекс ответил не на всё: {y.errors[0]}</p>)}
      <p className="tiny">{btn}</p>
    </>
  );
}

function Today({ s, reload, run, busy }: { s: RashidState; reload: () => void; run: (w: string) => void; busy: string }) {
  const d = s.days[0]?.v;
  const g = d?.gsc;
  const fresh = s.urls.fresh || [];
  const bySec = SECS.map((k) => [k, fresh.filter((u) => u.sec === k)] as const).filter(([, l]) => l.length);
  const day = fresh.filter((u) => Date.now() - Date.parse(u.first_seen) < 86400000).length;
  return (
    <div className="rsd-today">
      <div className="rsd-hero">
        <div><b>{g ? nf(g.pages) : '—'}</b><span>страниц с показами в Google</span><small>за 28 дней · в карте сайта {nf(s.urls.known)}</small></div>
        <div><b>+{nf(day)}</b><span>новых адресов</span><small>за сутки</small></div>
      </div>
      {g && (
        <div className="kh-kv">
          <div><b>{nf(g.week.impr)}</b>показов, 7 дн.<small className="rsd-d">{pct(g.week.impr, g.prev.impr)}</small></div>
          <div><b>{nf(g.week.clicks)}</b>кликов, 7 дн.<small className="rsd-d">{pct(g.week.clicks, g.prev.clicks)}</small></div>
          <div><b>{g.near.length}</b>почти в топ-10</div>
        </div>
      )}
      <BingBox b={d?.bing} run={run} busy={busy} />
      <YandexBox y={s.st.yandex} err={s.st.yandex_err} run={run} busy={busy} />
      {g && <><div className="hq-sec"><span>Показы за 14 дней</span><i>данные Google до {dm(g.until)}</i></div><Spark pts={g.spark} /></>}
      {!g && <p className="tiny">Цифры Search Console появятся после утреннего разбора (07:45). {s.days.length ? '' : <button type="button" className="link-btn" disabled={!!busy} onClick={() => run('day')}>Разобрать сейчас</button>}</p>}
      {d?.summary && <div className="rsd-say"><TeamFace id="rashid" size={22} /><p>{d.summary}</p></div>}
      {(d?.advice || []).length > 0 && <>
        <div className="hq-sec"><span>Советы на сегодня · {d!.advice!.length}</span></div>
        {d!.advice!.map((x, i) => <Advice key={i} s={s} x={x} from={`day:${s.days[0].k}`} reload={reload} />)}
        <SendAll s={s} xs={d!.advice!} from={`day:${s.days[0].k}`} reload={reload} />
      </>}
      <div className="hq-sec"><span>Новое за 30 дней</span><i>{s.st.sitemap ? `карта сайта ${hm(s.st.sitemap.at)}` : 'ещё не смотрел'}</i></div>
      {!bySec.length && <p className="hq-empty">{s.st.sitemap?.seed ? 'Запомнил все адреса сайта. Дальше буду следить за каждым новым.' : 'Новых адресов пока нет.'}</p>}
      {bySec.map(([k, l]) => <SecBox key={k} sec={k} list={l} />)}
      <p className="tiny">Google не даёт роботам просить индексацию обычных страниц. Рашид сам отправляет новые адреса в IndexNow (Bing и Яндекс, через Bing ищет ChatGPT) и обновляет карту сайта в Google, а если страница застряла, даёт ссылку: «Запросить индексацию» нажимаешь ты в Search Console.</p>
      {(d?.stuck || []).length > 0 && <>
        <div className="hq-sec"><span>Застряли больше 3 дней · {d!.stuck.length}</span></div>
        {d!.stuck.map((u) => <div key={u.url} className="rsd-url"><a href={`https://living-muslim.app${u.url}`} target="_blank" rel="noopener noreferrer">{u.url}</a><small>{u.note} <a href={scInspect(u.url)} target="_blank" rel="noopener noreferrer">Запросить индексацию ›</a></small></div>)}
      </>}
      <div className="kh-run">
        <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('sitemap')}>{busy === 'sitemap' ? 'Смотрю…' : '↻ Новые адреса'}</button>
        <button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('inspect')}>{busy === 'inspect' ? 'Проверяю…' : 'Проверить в Google'}</button>
      </div>
    </div>
  );
}

function Queries({ s, run, busy }: { s: RashidState; run: (w: string) => void; busy: string }) {
  const [f, setF] = useState<'all' | 'ru' | 'en'>('all');
  const [all, setAll] = useState(false);
  const g = s.days[0]?.v?.gsc;
  const qs = (g?.queries || []).filter((q) => f === 'all' || (f === 'ru' ? isRu(q.q) : !isRu(q.q)));
  const serp = s.serp[0]?.v;
  const move = (q: Pick<RsQuery, 'pos' | 'was'>) => {
    if (q.was == null) return <i className="rsd-mv">•</i>;
    const d = Math.round(q.was - q.pos);
    return d > 0 ? <i className="rsd-mv mv-up">↑{d}</i> : d < 0 ? <i className="rsd-mv mv-down">↓{-d}</i> : <i className="rsd-mv">=</i>;
  };
  return (
    <div className="rsd-q">
      <div className="hk-tabs rsd-f">
        {(['all', 'ru', 'en'] as const).map((k) => <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(k)}>{k === 'all' ? 'Все' : k.toUpperCase()}</button>)}
      </div>
      {!g && <p className="hq-empty">Запросы появятся после утреннего разбора (07:45).</p>}
      {g && <>
        <div className="rsd-tbl">
          <div className="rsd-tr h"><span>Запрос · 7 дней</span><span>Место</span><span>Клики</span><span>Показы</span></div>
          {qs.slice(0, all ? 60 : 15).map((q) => <div key={q.q} className="rsd-tr"><span>{q.q}</span><span>{Math.round(q.pos)} {move(q)}</span><span>{q.clicks}</span><span>{q.impr}</span></div>)}
        </div>
        {!all && qs.length > 15 && <button type="button" className="link-btn" onClick={() => setAll(true)}>Все {qs.length}</button>}
        {g.near.length > 0 && <>
          <div className="hq-sec"><span>Почти в топ-10</span><i>легко дотянуть</i></div>
          {g.near.map((q) => <div key={q.q} className="kh-off"><span>{q.q}<small> · {Math.round(q.pos)} место · {q.impr} показов</small></span></div>)}
        </>}
        {g.countries.length > 0 && <>
          <div className="hq-sec"><span>Страны</span><i>показы · клики</i></div>
          <div className="kh-chips rsd-cc">{g.countries.map((c) => <span key={c.c}>{c.c.toUpperCase()} {c.impr} · {c.clicks}</span>)}</div>
        </>}
      </>}
      {(s.days[0]?.v?.bing?.queries || []).length > 0 && <>
        <div className="hq-sec"><span>Запросы в Bing · 7 дней</span><i>через Bing ищут ChatGPT и Copilot</i></div>
        <div className="rsd-tbl">
          <div className="rsd-tr h"><span>Запрос</span><span>Место</span><span>Клики</span><span>Показы</span></div>
          {s.days[0]!.v!.bing!.queries.filter((q) => f === 'all' || (f === 'ru' ? isRu(q.q) : !isRu(q.q))).slice(0, all ? 60 : 10).map((q) => <div key={q.q} className="rsd-tr"><span>{q.q}</span><span>{Math.round(q.pos)}</span><span>{q.clicks}</span><span>{q.impr}</span></div>)}
        </div>
      </>}
      <div className="hq-sec"><span>Места в Google</span><i>{serp ? `Treg · ${dm(serp.at)}` : 'по понедельникам'}</i></div>
      {!serp && <p className="tiny">Каждый понедельник в 07:30 Рашид смотрит, на каком мы месте по {(s.cfg.track?.length || DEFAULT_TRACK.length)} запросам (топ-30 Google, телефон).</p>}
      {serp && (
        <div className="rsd-tbl">
          <div className="rsd-tr h s"><span>Запрос</span><span>Страна</span><span>Место</span></div>
          {serp.rows.map((r) => <div key={`${r.q}${r.c}`} className="rsd-tr s"><span>{r.q}{r.top?.length ? <small>выше: {r.top.join(', ')}</small> : null}</span><span>{r.c}</span><span>{r.error ? '—' : r.pos == null ? 'нет в 30' : <>{r.pos} {r.was != null ? move({ pos: r.pos, was: r.was }) : null}</>}</span></div>)}
        </div>
      )}
      <div className="kh-run"><button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('serp')}>{busy === 'serp' ? 'Смотрю места…' : '↻ Проверить места сейчас'}</button></div>
      <p className="tiny">Одна проверка мест стоит около $0,07 в Treg.</p>
    </div>
  );
}

function Geo({ s, reload, run, busy }: { s: RashidState; reload: () => void; run: (w: string) => void; busy: string }) {
  const [ex, setEx] = useState<number | null>(null);
  const g = s.geo[0]?.v;
  const prev = s.geo[1]?.v;
  const go = s.st.geo?.on ? s.st.geo : null;
  const total = (s.cfg.qs?.length || DEFAULT_QS.length);
  const examples = (g?.res || []).filter((r) => Object.values(r.by).some((x) => x.brands?.length || x.named));
  return (
    <div className="rsd-geo">
      {go && <p className="bs-warn">Идёт проверка: {go.i ?? 0} из {total} вопросов. Один вопрос каждые 5 минут, итог придёт через Хадиджу.</p>}
      {!g && !go && <p className="hq-empty">Ещё не проверял. Проверка идёт по воскресеньям с 10:00: {total} вопросов, которые задают наши люди, четырём ИИ-поисковикам.</p>}
      {g && <>
        <div className="rsd-hero one"><div><b>{g.named} из {g.total}</b><span>вопросов, где нас называют</span><small>{prev ? `неделю назад ${prev.named}` : `проверка ${dm(g.at)}`}</small></div></div>
        <div className="rsd-eng">
          {(Object.keys(ENGINES) as (keyof typeof ENGINES)[]).map((e) => {
            const x = g.by_engine[e];
            if (!x) return null;
            return <div key={e}><span className={`rsd-e e-${e}`}>{ENGINES[e]}</span><i style={{ width: `${Math.max(4, (x.named / Math.max(1, x.asked)) * 100)}%` }} /><b>{x.named} из {x.asked}{x.cited ? ` · ссылок ${x.cited}` : ''}</b></div>;
          })}
        </div>
        {g.brands.length > 0 && <>
          <div className="hq-sec"><span>Кого называют вместо нас</span></div>
          <div className="kh-chips rsd-cc">{g.brands.map(([b, n]) => <span key={b}>{b} · {n}</span>)}</div>
        </>}
        {g.summary && <div className="rsd-say"><TeamFace id="rashid" size={22} /><p>{g.summary}</p></div>}
        {(g.actions || []).length > 0 && <>
          <div className="hq-sec"><span>Что сделать, чтобы нас цитировали</span></div>
          {g.actions!.map((x, i) => <Advice key={i} s={s} x={x} from={`geo:${s.geo[0].k}`} reload={reload} />)}
          <SendAll s={s} xs={g.actions!} from={`geo:${s.geo[0].k}`} reload={reload} />
        </>}
        {examples.length > 0 && <>
          <div className="hq-sec"><span>Примеры вопросов</span><i>{examples.length}</i></div>
          {examples.slice(0, ex === -1 ? 30 : 4).map((r, i) => (
            <button key={r.q} type="button" className="rsd-ex" onClick={() => setEx(ex === i ? null : i)}>
              <b>«{r.q}»</b>
              <span>{Object.entries(r.by).map(([e, x]) => <i key={e} className={x.error ? 'err' : x.named ? 'yes' : 'no'}>{ENGINES[e as keyof typeof ENGINES] ?? e}{x.error ? ' —' : x.named ? ' ✓' : ''}</i>)}</span>
              {(() => { const b = [...new Set(Object.values(r.by).flatMap((x) => x.brands || []))]; return b.length ? <small>Называют: {b.join(', ')}.</small> : null; })()}
              {ex === i && Object.entries(r.by).filter(([, x]) => x.said).map(([e, x]) => <small key={e} className="rsd-said"><b>{ENGINES[e as keyof typeof ENGINES] ?? e}:</b> {x.said}</small>)}
            </button>
          ))}
          {ex !== -1 && examples.length > 4 && <button type="button" className="link-btn" onClick={() => setEx(-1)}>Все примеры</button>}
        </>}
      </>}
      <div className="kh-run"><button type="button" className="ghost-btn" disabled={!!busy || !!go} onClick={() => run('geo')}>{busy === 'geo' ? 'Спрашиваю…' : go ? 'Проверка идёт' : '↻ Проверить сейчас'}</button></div>
      <p className="tiny">Вся проверка ({total} вопросов × 4 поисковика) стоит около $2. Вопросы меняются в «Настройках».</p>
    </div>
  );
}

function Articles({ s, run, busy }: { s: RashidState; run: (w: string) => void; busy: string }) {
  const list = rsReviews(s);
  const [arts, setArts] = useState<Art[] | null>(null);
  const [sent, setSent] = useState<Record<string, string>>({});
  const loadArts = () => loadBlog().then((d) => setArts(d.list)).catch(() => setArts([]));
  useEffect(() => { void loadArts(); }, []);
  const fix = async (rv: RsReview, pairSlug?: string) => {
    const k = `${rv.lang}:${rv.slug}`;
    setSent((m) => ({ ...m, [k]: 'busy' }));
    const r = await blogFix(rv.lang, rv.slug, rv, pairSlug);
    setSent((m) => ({ ...m, [k]: r.r === 'ok' ? 'ok' : 'err' }));
    void loadArts();
  };
  const blog = (s.urls.fresh || []).filter((u) => u.sec === 'blog');
  return (
    <div className="rsd-art">
      <p className="tiny">Рашид проверяет каждую статью «SEO Geo», пока она ждёт твоего «Утвердить». Его оценка видна прямо в карточке утверждения (Решить → статья), там же и здесь кнопка «Вернуть авторам с замечаниями Рашида»: замечания уходят в проект «SEO Geo» (blog/_review.json), статья не выйдет, пока не придёт исправленная. Сам Рашид файл не правит.</p>
      {!list.length && <p className="hq-empty">Пока не проверил ни одной статьи. Проверяет по одной каждые 15 минут, когда есть ждущие.</p>}
      {list.slice(0, 12).map((r) => (
        <div key={`${r.lang}${r.slug}`} className="rsd-artc">
          <div className="rsd-art-h"><b>{r.title}</b><small>blog/{r.lang} · {r.slug} · {ago(r.at)}</small></div>
          {(() => {
            const a = arts?.find((x) => x.lang === r.lang && x.slug === r.slug);
            const k = `${r.lang}:${r.slug}`;
            const can = a && !a.live_at && a.status !== 'fix' && a.status !== 'skip' && a.sha === r.sha && sent[k] !== 'ok';
            return <>
              <RashidCheck r={r} old={Boolean(a && a.sha !== r.sha)} busy={sent[k] === 'busy'} onFix={can ? () => fix(r, a.pair || arts?.find((x) => x.pair === a.slug)?.slug) : undefined} />
              {sent[k] === 'ok' && <p className="tiny rsd-msg">✓ Ушло авторам «SEO Geo». Статья не выйдет, пока не придёт исправленная. {FIX_FLOW}</p>}
              {sent[k] === 'err' && <p className="tiny hk-warn">Не получилось отправить. Проверь интернет и попробуй ещё раз.</p>}
              {a?.status === 'fix' && sent[k] !== 'ok' && <p className="tiny">У авторов на исправлении{a.decided ? ` с ${new Date(a.decided).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}. {FIX_FLOW}</p>}
              {a?.live_at && <p className="tiny">Уже вышла: исправить её можно только новой версией от авторов.</p>}
            </>;
          })()}
          {r.fixes.length > 0 && <details className="rsd-fx"><summary>Замечания для авторов · {r.fixes.length}</summary><ol>{r.fixes.map((f, i) => <li key={i}>{f}</li>)}</ol></details>}
        </div>
      ))}
      {blog.length > 0 && <>
        <div className="hq-sec"><span>После выхода</span></div>
        {blog.slice(0, 10).map((u) => <div key={u.url} className="rsd-url"><a href={u.url} target="_blank" rel="noopener noreferrer">{path(u.url)}</a><i className={`rsd-g ${G_LABEL[u.google][1]}`}>{G_LABEL[u.google][0]}</i><small>вышла {dm(u.first_seen)}{u.sent ? ' · отправил в IndexNow' : ''}</small></div>)}
      </>}
      <div className="kh-run"><button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('rev')}>{busy === 'rev' ? 'Читаю статью…' : '↻ Проверить следующую статью'}</button></div>
    </div>
  );
}

function PropCard({ p, cfg, set }: { p: RsProp; cfg: RsCfg; set: (c: RsCfg) => Promise<void> }) {
  return (
    <div className="rsd-adv rsd-prop">
      <p><b>{p.t}</b></p>
      {p.why && <small>{p.why}</small>}
      <div className="kt-acts">
        <button type="button" className="p" onClick={() => set({ rules: [...(cfg.rules || []), { id: uid(), t: p.t, on: true, at: new Date().toISOString(), from: p.id }].slice(-30) })}>Включить</button>
        <button type="button" onClick={() => set({ props_no: [...(cfg.props_no || []), p.id].slice(-30) })}>Нет</button>
      </div>
    </div>
  );
}

function Skills({ s, set }: { s: RashidState; set: (c: RsCfg) => Promise<void> }) {
  const [v, setV] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const cfg = s.cfg;
  const rules = cfg.rules || [];
  const props = rsPropsNew(s);
  const off = cfg.base_off || {};
  const n = BASE.filter((g) => !off[g.id]).reduce((a, g) => a + g.rules.length, 0) + rules.filter((r) => r.on !== false).length;
  return (
    <div className="rsd-pane rsd-sk">
      <p className="tiny">Навыков сейчас: {n}. База SEO и GEO вшита с первого дня. Твои правила сильнее базы. Раз в неделю Рашид сам предлагает новые навыки, включаешь ты.</p>
      {props.length > 0 && <>
        <div className="hq-sec"><span>Предлагает на этой неделе · {props.length}</span></div>
        {props.map((p) => <PropCard key={p.id} p={p} cfg={cfg} set={set} />)}
      </>}
      <div className="hq-sec"><span>Твои правила</span><i>{rules.length}</i></div>
      {!rules.length && <p className="hq-empty">Пока нет. Добавь здесь или скажи в «Спросить Рашида» («всегда…», «никогда…»).</p>}
      {rules.map((r) => (
        <div key={r.id} className="kh-tog rsd-rule">
          <span>{r.t}<small>{r.from?.startsWith('p') ? 'его предложение' : 'от тебя'}, {dm(r.at)}</small></span>
          <span className="rsd-rule-a">
            <button type="button" className={`uo-sw${r.on !== false ? ' on' : ''}`} aria-pressed={r.on !== false} aria-label="Включено" onClick={() => set({ rules: rules.map((y) => (y.id === r.id ? { ...y, on: y.on === false } : y)) })}><i /></button>
            <button type="button" className="link-btn" onClick={() => { if (confirm('Удалить правило?')) void set({ rules: rules.filter((y) => y.id !== r.id) }); }}>Удалить</button>
          </span>
        </div>
      ))}
      <form className="bs-add" onSubmit={(e) => { e.preventDefault(); const t = v.trim(); if (t) void set({ rules: [...rules, { id: uid(), t, on: true, at: new Date().toISOString() }].slice(-30) }); setV(''); }}>
        <input value={v} onChange={(e) => setV(e.target.value)} placeholder="Новое правило: «всегда…», «никогда…»" maxLength={300} />
        <button type="submit" className="ghost-btn" disabled={!v.trim()}>Добавить</button>
      </form>
      <div className="hq-sec"><span>База с первого дня</span></div>
      {BASE.map((g) => (
        <div key={g.id} className="rsd-base">
          <div className="kh-tog">
            <button type="button" className="rsd-base-h" onClick={() => setOpen(open === g.id ? null : g.id)}><span className="rsd-ic" aria-hidden="true">{g.icon}</span><span>{g.t}<small>{g.rules.length} правил · {open === g.id ? 'свернуть' : 'показать'}</small></span></button>
            <button type="button" className={`uo-sw${!off[g.id] ? ' on' : ''}`} aria-pressed={!off[g.id]} aria-label={g.t} onClick={() => set({ base_off: { ...off, [g.id]: !off[g.id] } })}><i /></button>
          </div>
          {open === g.id && <ul className="rsd-rules">{g.rules.map((r, i) => <li key={i}>{r}</li>)}</ul>}
        </div>
      ))}
    </div>
  );
}

const WHERE = RS_WHERE;

function Flow({ st }: { st: RsTask['st'] }) {
  const n = st === 'ok' ? 0 : st === 'took' ? 1 : st === 'done' ? 2 : -1;
  if (n < 0) return null;
  return <div className="rsd-flow">{['Ждёт', 'Взял', 'Сделано'].map((x, i) => <span key={x} className={i <= n ? 'on' : ''}>{x}</span>)}</div>;
}

function TaskRow({ x, set }: { x: RsTask; set: (id: string, p: Partial<RsTask>) => void }) {
  return (
    <div className={`rsd-task rsd-ts-${x.st}`}>
      <p><ToChip to={x.to} /> <span className={`rsd-st rsd-s-${x.st}`}>{RS_ST[x.st]}</span>{x.from && (x.from.endsWith(':auto') || x.from.startsWith('chat:')) ? <small> · дал: {rsFrom(x.from)}</small> : null}</p>
      <p className="rsd-tt">{x.t}</p>
      {x.why && <small>Зачем: {x.why}</small>}
      {x.st !== 'new' && <Flow st={x.st} />}
      {(x.st === 'ok' || x.st === 'took') && <small className="rsd-where">Где: {WHERE[x.to]}.{x.by ? ` ${x.by}.` : ''}</small>}
      {x.ans ? <TaskAnswer x={x} /> : x.res && <small className="rsd-where">Итог: {x.res}</small>}
      <div className="kt-acts">
        {x.st === 'new' && <><button type="button" className="p" onClick={() => set(x.id, { st: 'ok' })}>Отправить: {RS_TO[x.to] ?? x.to}</button><button type="button" onClick={() => set(x.id, { st: 'no' })}>Не надо</button></>}
        {(x.st === 'ok' || x.st === 'took') && <><button type="button" className="p" onClick={() => set(x.id, { st: 'done', by: 'отметил ты' })}>Сделано ✓</button><button type="button" onClick={() => set(x.id, { st: 'no' })}>Отменить</button></>}
        {(x.st === 'done' || x.st === 'no') && <button type="button" className="link-btn" onClick={() => set(x.id, { st: x.st === 'no' ? 'new' : 'ok', res: '' })}>Вернуть</button>}
      </div>
    </div>
  );
}

/** The tasks for the team; also the «Решить» card of his drafts. */
export function RashidTasks({ s, reload, only }: { s: RashidState; reload: () => void; only?: 'new' }) {
  const all = s.tasks?.list || [];
  const list = all.filter((x) => (only ? x.st === only : true));
  // «Отправить»: the one it is for answers by itself right after (api/_task_run.js, 08.12.2026).
  const set = async (id: string, p: Partial<RsTask>) => { try { const l = await rsTasksPatch({ [id]: p }); if (p.st === 'ok') rsTasksAnswer(l.filter((y) => y.id === id && !y.ans), reload); } catch { alert('Не сохранилось.'); } reload(); };
  const fresh = list.filter((x) => x.st === 'new');
  const sendAll = async () => { try { const l = await rsTasksPatch(Object.fromEntries(fresh.map((x) => [x.id, { st: 'ok' as const }]))); rsTasksAnswer(l.filter((y) => fresh.some((f) => f.id === y.id)), reload); } catch { alert('Не сохранилось.'); } reload(); };
  const open = all.filter((x) => x.st === 'ok' || x.st === 'took').length;
  const done = all.filter((x) => x.st === 'done' && x.done && Date.now() - Date.parse(x.done) < 7 * 86400000).length;
  return (
    <div className="rsd-tasks">
      {!only && (open + done > 0) && <p className="tiny">В работе {open}, сделано за неделю {done}.</p>}
      {fresh.length > 0 && <button type="button" className="pri-btn big-btn rsd-btn" onClick={sendAll}>Отправить всем ({fresh.length})</button>}
      {list.map((x) => <TaskRow key={x.id} x={x} set={set} />)}
    </div>
  );
}

const ASK_CHIPS = ['Что важнее всего сделать на этой неделе?', 'Почему страница не попадает в Google?', 'Какие статьи блога нам нужны?', 'Как сделать, чтобы ChatGPT нас советовал?'];

function Chat({ s, set }: { s: RashidState; set: (c: RsCfg) => Promise<void> }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ me: boolean; t: string; rule?: string; saved?: boolean; task?: { to: string; t: string } }[]>([]);
  const mic = useMic(setQ);
  const ask = async (text: string) => {
    text = text.trim();
    if (!text || busy) return;
    const hist = lines.map((l) => ({ me: l.me, t: l.t }));
    setLines((l) => [...l, { me: true, t: text }]); setQ(''); setBusy(true);
    const r = await rashidOp<{ say?: string; rule?: string; task?: { to: string; t: string } | null }>({ act: 'chat', q: text, hist });
    setBusy(false);
    setLines((l) => [...l, { me: false, t: r.say || (r.error === 'owner' ? 'Это только для владельца.' : 'Не получилось ответить. Попробуй ещё раз.'), rule: r.rule || undefined, task: r.task || undefined }]);
  };
  const remember = async (i: number, t: string) => {
    await set({ rules: [...(s.cfg.rules || []), { id: uid(), t, on: true, at: new Date().toISOString() }].slice(-30) });
    setLines((l) => l.map((x, j) => (j === i ? { ...x, saved: true } : x)));
  };
  return (
    <div className="kt-fix rsd-chat">
      {lines.map((l, i) => (
        <div key={i} className="rsd-line">
          <p className={l.me ? 'me' : 'her'}>{!l.me && <TeamFace id="rashid" size={20} />}{l.t}</p>
          {l.rule && (l.saved ? <p className="her bs-mem">✓ Запомнил: «{l.rule}». Правило во вкладке «Навыки».</p>
            : <div className="rsd-mem"><span>Запомнить как правило? «{l.rule}»</span><button type="button" className="ghost-btn" onClick={() => remember(i, l.rule!)}>Запомнить</button></div>)}
          {l.task && <TaskOffer task={l.task} from="chat:rashid" />}
        </div>
      ))}
      {busy && <AiWork steps={['Получил вопрос', 'Смотрю данные сайта и пишу ответ']} now={1} typical="обычно до минуты" />}
      {!lines.length && <div className="kt-chips">{ASK_CHIPS.map((c) => <button key={c} type="button" disabled={busy} onClick={() => ask(c)}>{c}</button>)}</div>}
      <form className={`hk-input${mic.rec ? ' rec' : ''}`} onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
        <textarea value={q} rows={1} maxLength={1500} onChange={(e) => setQ(e.target.value)} placeholder={mic.rec ? 'Говори…' : 'Спроси Рашида…'} />
        {q.trim() ? <button type="submit" className="pri-btn" disabled={busy}>➤</button>
          : <button type="button" className={`hk-mic${mic.rec ? ' on' : ''}`} onClick={() => mic.start(q)} aria-label="Сказать голосом">{mic.rec ? <i /> : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </form>
      {mic.err && <p className="tiny hk-warn">{mic.err}</p>}
    </div>
  );
}

function Report({ s, reload, set, run, busy }: { s: RashidState; reload: () => void; set: (c: RsCfg) => Promise<void>; run: (w: string) => void; busy: string }) {
  const w = s.weeks[0];
  return (
    <div className="rsd-rep">
      {!w && <p className="hq-empty">Первый недельный отчёт придёт в понедельник в 07:50, Хадиджа принесёт его в утренней сводке.</p>}
      {w && <>
        <div className="hq-sec"><span>Неделя в поиске</span><i>с {dm(w.k.slice(5))}</i></div>
        <div className="rsd-say big"><TeamFace id="rashid" size={26} /><p>{w.v.head}</p></div>
        {w.v.best && <p className="rsd-bw"><b className="ok">Лучшее:</b> {w.v.best}</p>}
        {w.v.worst && <p className="rsd-bw"><b className="bad">Хуже:</b> {w.v.worst}</p>}
        {!!w.v.tasks?.total && <div className="rsd-wk">
          <b>Задачи прошлой недели: сделано {w.v.tasks.done} из {w.v.tasks.total}</b>
          {w.v.tasks.lines.map((x, i) => <p key={i}><ToChip to={x.to} /> <span className={`rsd-st rsd-s-${x.st}`}>{RS_ST[x.st]}</span> {x.t}{x.res ? <small> · {x.res}</small> : null}</p>)}
        </div>}
      </>}
      {(s.tasks?.list || []).length > 0 && <>
        <div className="hq-sec"><span>Задачи команде</span><i>{rsTasksNew(s).length ? `ждут «Отправить» ${rsTasksNew(s).length}` : 'Ждёт → Взял → Сделано'}</i></div>
        <RashidTasks s={s} reload={reload} />
      </>}
      <div className="kh-run"><button type="button" className="ghost-btn" disabled={!!busy} onClick={() => run('week')}>{busy === 'week' ? 'Разбираю неделю… (до 2 минут)' : '↻ Сделать отчёт сейчас'}</button></div>
    </div>
  );
}

function Settings({ s, set, run, busy }: { s: RashidState; set: (c: RsCfg) => Promise<void>; run: (w: string) => void; busy: string }) {
  const cfg = s.cfg;
  const [nq, setNq] = useState('');
  const [nt, setNt] = useState('');
  const [loc, setLoc] = useState(2528);
  const qs = cfg.qs?.length ? cfg.qs : DEFAULT_QS;
  const track = cfg.track?.length ? cfg.track : DEFAULT_TRACK;
  const sp = s.st.spent;
  const month = new Date().toISOString().slice(0, 7);
  const spent = sp?.m === month ? sp : { ai: 0, treg: 0 };
  const lim = cfg.limit || 60;
  const eoff = cfg.engines_off || {};
  return (
    <div className="rsd-pane rsd-set">
      <div className="hq-sec"><span>Расходы в этом месяце</span></div>
      <div className="kh-kv"><div><b>${(spent.ai || 0).toFixed(2)}</b>Claude</div><div><b>${(spent.treg || 0).toFixed(2)}</b>Treg</div><div><b>${lim}</b>лимит</div></div>
      <div className="hq-rule"><b>Лимит на Рашида в месяц</b><div className="hq-tri">{[30, 60, 100].map((n) => <button key={n} type="button" aria-pressed={lim === n} onClick={() => set({ limit: n })}>${n}</button>)}</div><small>Дойдёт до лимита, остановит проверки ИИ до следующего месяца, Хадиджа скажет.</small></div>
      <div className="hq-rule"><b>Из них Treg (места и ИИ-поиск)</b><div className="hq-tri">{[5, 15, 30].map((n) => <button key={n} type="button" aria-pressed={(cfg.treg || 15) === n} onClick={() => set({ treg: n })}>${n}</button>)}</div></div>
      <div className="hq-rule"><b>Рашид работает</b><div className="hq-tri"><button type="button" aria-pressed={!cfg.off} onClick={() => set({ off: false })}>Да</button><button type="button" aria-pressed={Boolean(cfg.off)} onClick={() => set({ off: true })}>Пауза</button></div></div>
      <div className="hq-sec"><span>ИИ-поисковики</span></div>
      {(Object.keys(ENGINES) as (keyof typeof ENGINES)[]).map((e) => (
        <div key={e} className="kh-tog"><span>{ENGINES[e]}<small>{e === 'claude' ? 'Claude с поиском в интернете' : 'через Treg'}</small></span><button type="button" className={`uo-sw${!eoff[e] ? ' on' : ''}`} aria-pressed={!eoff[e]} aria-label={ENGINES[e]} onClick={() => set({ engines_off: { ...eoff, [e]: !eoff[e] } })}><i /></button></div>
      ))}
      <div className="hq-sec"><span>Вопросы для ИИ-поиска</span><i>{qs.length} из 40</i></div>
      <details className="rsd-fx"><summary>Показать вопросы</summary>
        {qs.map((q) => <div key={q} className="kh-off"><span>{q}</span><button type="button" className="link-btn" onClick={() => set({ qs: qs.filter((y) => y !== q) })}>Убрать</button></div>)}
      </details>
      <form className="bs-add" onSubmit={(e) => { e.preventDefault(); const t = nq.trim(); if (t && !qs.includes(t)) void set({ qs: [...qs, t].slice(0, 40) }); setNq(''); }}>
        <input value={nq} onChange={(e) => setNq(e.target.value)} placeholder="Вопрос, как его задаёт человек" maxLength={200} />
        <button type="submit" className="ghost-btn" disabled={!nq.trim()}>Добавить</button>
      </form>
      <div className="hq-sec"><span>Запросы, за местами которых следит</span><i>{track.length} из 20</i></div>
      {track.map((t) => <div key={`${t.q}${t.loc}`} className="kh-off"><span>{t.q}<small> · {LOC[t.loc] ?? t.loc}</small></span><button type="button" className="link-btn" onClick={() => set({ track: track.filter((y) => !(y.q === t.q && y.loc === t.loc)) })}>Убрать</button></div>)}
      <form className="bs-add" onSubmit={(e) => { e.preventDefault(); const q = nt.trim().toLowerCase(); if (q && !track.some((y) => y.q === q && y.loc === loc)) void set({ track: [...track, { q, lang: isRu(q) ? 'ru' : 'en', loc }].slice(0, 20) }); setNt(''); }}>
        <input value={nt} onChange={(e) => setNt(e.target.value)} placeholder="запрос, напр. время намаза роттердам" maxLength={120} />
        <select value={loc} onChange={(e) => setLoc(Number(e.target.value))} aria-label="Страна">{Object.entries(LOC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button type="submit" className="ghost-btn" disabled={!nt.trim()}>+</button>
      </form>
      <div className="hq-sec"><span>Запустить вручную</span></div>
      <div className="kh-run rsd-runs">
        {([['sitemap', 'Карта сайта'], ['inspect', 'Индексация'], ['day', 'Разбор дня'], ['rev', 'Статья'], ['serp', 'Места'], ['week', 'Недельный отчёт'], ['geo', 'ИИ-поиск']] as const).map(([k, t]) => <button key={k} type="button" className="ghost-btn" disabled={!!busy} onClick={() => run(k)}>{busy === k ? '…' : t}</button>)}
      </div>
      <div className="amn-can"><b className="ok">✓ Может</b>читать Search Console и Google Analytics, отправлять новые адреса в IndexNow и карту сайта в Google, читать статьи «SEO Geo», смотреть места и ИИ-поиск через Treg (до лимита)</div>
      <div className="amn-can"><b className="no">✕ Не может</b>трогать деньги, базу, код и выкладку сайта, править статьи и публиковать</div>
    </div>
  );
}

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire rsd-hire">
        <TeamFace id="rashid" size={64} />
        <h3>Рашид · SEO и GEO</h3>
        <p>«Ведущий верным путём». Следит, чтобы Living Muslim находили в Google и чтобы о нас говорили ИИ-поисковики. Каждый день работает на Claude Sonnet 5.5, недельные отчёты пишет на Opus 5.5.</p>
      </div>
      <div className="rsd-does">
        <p>🔎 Каждый день: попало ли новое в Google, отправляет на индексацию</p>
        <p>📈 Запросы и места по сервисам и городам</p>
        <p>🤖 ИИ-поиск: называют ли нас ChatGPT, Perplexity, Google AI, Claude</p>
        <p>📝 Проверяет статьи «SEO Geo» до выхода</p>
        <p>📋 В понедельник отчёт через Хадиджу и задачи команде</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Доступы</b>Search Console и Google Analytics (только чтение), папка «SEO Geo» (только читает), Treg с лимитом $15 в месяц</div>
      <div className="amn-can"><b className="no">✕ Нет доступа</b>деньги, база, код и выкладка сайта. Ничего не публикует сам</div>
      <button type="button" className="pri-btn big-btn rsd-btn" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await rashidCfgSet({ hired: true }); await rashidOp({ act: 'run', what: 'sitemap' }); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить rashid.sql в Supabase.' : 'Не получилось. Проверь интернет.'); }
        setBusy(false);
      }}>{busy ? 'Рашид смотрит сайт…' : 'Нанять Рашида'}</button>
      <p className="tiny">После найма сразу запомнит все адреса сайта, а дальше будет следить за каждым новым. Лимит расходов $60 в месяц, меняется в настройках.</p>
    </div>
  );
}

type View = 'today' | 'ask' | 'q' | 'geo' | 'art' | 'news' | 'skills' | 'rep' | 'set';
const RUN_SAY: Record<string, (r: string) => string> = {
  sitemap: (r) => (/seed/.test(r) ? 'Запомнил все адреса сайта.' : /\+0\b/.test(r) ? 'Новых адресов нет.' : `Готово: ${r.replace('sitemap', 'адресов в карте')}.`),
  inspect: (r) => (/inspect (\d+)/.test(r) ? `Проверил в Google: ${r.match(/inspect (\d+)/)![1]}.` : 'Нечего проверять: все новые адреса уже проверены сегодня.'),
  day: () => 'Разбор дня готов.', rev: (r) => (/rev /.test(r) ? 'Проверил статью.' : 'Нет статей, которые ждут проверки.'),
  yandex: (r) => { const m = r.match(/yandex (\S+) in search, sent (\d+)(?:, (\d+) skipped)?/); return m ? `Яндекс проверен: страниц в поиске ${m[1] === '?' ? 'пока нет данных' : m[1]}, на переобход отправил ${m[2]}${m[3] ? `, Яндекс не ответил на ${m[3]} запрос(а), подробности ниже` : ''}.` : 'Яндекс проверен.'; },
  serp: () => 'Места обновлены.', week: () => 'Недельный отчёт готов.', geo: () => 'Начал проверку ИИ-поиска: задал первый вопрос, дальше по одному каждые 5 минут.',
};

export function AdminRashid({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<RashidState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<View>(() => { try { const t = sessionStorage.getItem('lm.rsTab'); sessionStorage.removeItem('lm.rsTab'); if (t && ['today', 'ask', 'q', 'geo', 'art', 'news', 'skills', 'rep', 'set'].includes(t)) return t as View; } catch { /* */ } return 'today'; });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [newsN, setNewsN] = useState(0);
  const reload = () => { rashidLoad(8).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Рашиду нужна своя таблица: запусти supabase/rashid.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const set = async (p: RsCfg) => { try { await rashidCfgSet(p); reload(); } catch { alert('Не сохранилось.'); } };
  const run = async (what: string) => {
    setBusy(what); setMsg('');
    const r = await rashidOp<{ r?: string }>({ act: 'run', what });
    setBusy('');
    const t = String(r.r || '');
    setMsg(r.error ? `Не получилось${r.detail ? `: ${r.detail}` : ''}. Попробуй через минуту.` : /error/.test(t) ? `Ошибка: ${t}` : t === 'paused' ? 'Рашид на паузе.' : (RUN_SAY[what]?.(t) ?? 'Готово.'));
    reload();
  };
  const tasksNew = rsTasksNew(s).length;
  const props = rsPropsNew(s).length;
  const tabs: [View, string, number?][] = [['today', 'Сегодня'], ['ask', 'Спросить'], ['q', 'Запросы'], ['geo', 'ИИ-поиск'], ['art', 'Статьи'], ['news', 'Новости', newsN], ['skills', 'Навыки', props], ['rep', 'Отчёт', tasksNew], ['set', 'Настройки']];
  const last = s.st.last;
  const fresh = s.st.sitemap?.fresh;
  return (
    <div className="kh-room rsd-room">
      <p className="tiny">{s.cfg.off ? '⏸ На паузе. ' : ''}{last ? `Работал ${ago(last)}` : 'Ещё не работал'}{s.st.sitemap ? ` · карта сайта в ${hm(s.st.sitemap.at)}${fresh ? `, новых адресов ${fresh}` : ''}` : ''}.{s.st.sitemap_err ? ` Ошибка карты сайта: ${s.st.sitemap_err}` : ''}</p>
      <div className="hk-tabs">
        {tabs.map(([k, t, n]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => { setView(k); setMsg(''); }}>{t}{n ? <em>{n}</em> : null}</button>)}
      </div>
      {msg && <p className="tiny rsd-msg" role="status">{msg}</p>}
      {view === 'today' && <><RashidInbox to="rashid" note="Страницы из этих задач Рашид сам проверяет в Google и закрывает, когда она там." /><Today s={s} reload={reload} run={run} busy={busy} /></>}
      {view === 'ask' && <div className="rsd-ask"><p className="tiny">Спроси Рашида про Google, ИИ-поиск, статьи и страницы сайта. Он отвечает по своим данным. Если скажешь «всегда…» или «никогда…», он предложит запомнить это как правило.</p><Chat s={s} set={set} /></div>}
      {view === 'q' && <Queries s={s} run={run} busy={busy} />}
      {view === 'geo' && <Geo s={s} reload={reload} run={run} busy={busy} />}
      {view === 'art' && <Articles s={s} run={run} busy={busy} />}
      {view === 'news' && <RashidNews onCount={setNewsN} />}
      {view === 'skills' && <Skills s={s} set={set} />}
      {view === 'rep' && <Report s={s} reload={reload} set={set} run={run} busy={busy} />}
      {view === 'set' && <Settings s={s} set={set} run={run} busy={busy} />}
    </div>
  );
}

// ===== «Решить» =====
export interface RsCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** What of Рашид waits for the owner: the weekly steps to confirm, his skill proposals. */
export function rashidCards(s: RashidState | null, reload: () => void): RsCard[] {
  const asks = (s?.tasks?.list || []).filter(tkAsking);
  const out: RsCard[] = [];
  // «Ждёт тебя» (14.12.2026): questions of Claude on the team's tasks, on top of «Решить», whether Рашид is hired or not.
  for (const x of asks) out.push({ key: `rs-q-${x.id}`, tag: [`${RS_TO[x.to] ?? x.to} · вопрос от ${x.ask?.by || 'Claude'}`, 'look'], rank: 3, node: (
    <div className="rsd-task">
      <p className="rsd-tt">{x.t}</p>
      <AskBlock x={x} reload={reload} />
    </div>) });
  if (!s?.cfg?.hired) return out;
  if (rsTasksNew(s).length) out.push({ key: 'rs-tasks', tag: ['задачи команде', 'look'], rank: 5, node: <><p className="tiny">{s.weeks[0]?.v?.head}</p><RashidTasks s={s} reload={reload} only="new" /></> });
  const set = async (id: string, p: Partial<RsTask>) => { try { await rsTasksPatch({ [id]: p }); } catch { alert('Не сохранилось.'); } reload(); };
  // Tasks for the owner himself: «Сделал / Позже / Не нужно».
  for (const x of rsTasksFor(s, 'owner')) out.push({ key: `rs-o-${x.id}`, tag: ['Рашид просит тебя', 'look'], rank: 6, node: (
    <div className="rsd-task">
      <p className="rsd-tt">{x.t}</p>
      {x.why && <small>Зачем: {x.why}</small>}
      <div className="kt-acts">
        <button type="button" className="p" onClick={() => set(x.id, { st: 'done', by: 'ты сделал' })}>Сделал</button>
        <button type="button" onClick={() => set(x.id, { later: new Date(Date.now() + 86400000).toISOString() })}>Позже</button>
        <button type="button" onClick={() => set(x.id, { st: 'no', by: 'ты: не нужно' })}>Не нужно</button>
      </div>
    </div>) });
  // New rules for Хабар and Башир: they work only after «Принять».
  for (const to of ['khabar', 'bashir'] as const) for (const x of rsTasksFor(s, to)) out.push({ key: `rs-a-${x.id}`, tag: [`Рашид → ${RS_TO[to]}у`, 'idea'], rank: 7, node: (
    <div className="rsd-task">
      <p className="rsd-tt">{x.t}</p>
      {x.why && <small>Зачем: {x.why}</small>}
      <small className="rsd-where">После «Принять» {RS_TO[to]} делает так всегда (правило в его «{to === 'khabar' ? 'Навыки' : 'Голос'}»).</small>
      <div className="kt-acts">
        <button type="button" className="p" onClick={async () => { try { await rashidAccept(to, x.t); } catch { alert('Не сохранилось.'); return; } await set(x.id, { st: 'done', by: 'ты принял, работает всегда', res: 'принято в навыки' }); }}>Принять</button>
        <button type="button" onClick={() => set(x.id, { st: 'no', by: 'ты отклонил' })}>Отклонить</button>
      </div>
    </div>) });
  for (const p of rsPropsNew(s)) out.push({ key: `rs-${p.id}`, tag: ['новый навык', 'idea'], rank: 7, node: <PropCard p={p} cfg={s.cfg} set={async (c) => { try { await rashidCfgSet(c); } catch { alert('Не сохранилось.'); } reload(); }} /> });
  return out;
}
/** What he did by himself, for «Сделали сами». */
export function rashidDone(s: RashidState | null): string[] {
  if (!s?.cfg?.hired) return [];
  const out: string[] = [];
  const day = Date.now() - 86400000;
  const yes = (s.urls.fresh || []).filter((u) => u.google === 'yes' && u.checked && Date.parse(u.checked) > day).length;
  if (yes) out.push(`Рашид: в Google новых страниц ${yes}`);
  const rev = rsReviews(s).filter((r) => Date.parse(r.at) > day).length;
  if (rev) out.push(`Рашид проверил статей: ${rev}`);
  return out;
}
