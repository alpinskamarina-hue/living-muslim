// «🔎 Ветки» in Сафир (27.12.2026, mockup /mnt/project-files/safir-threads-find approved by Ильгиз): threads of other people in
// Threads where our service helps, the same list for Ильгиз and Карина. A card → the answer Сафир prepared → «Скопировать и
// открыть ветку» → the person posts it in Threads → «Я ответил». Nothing goes out from here. Server: api/_safir_find.js.
import { useContext, useEffect, useState } from 'react';
import { SfMember, errText, when } from './SafirPost';
import { fdAct, fdCount, fdList, ownOp, safirCfgSet, type FdState, type SafirState } from '../safir';
import { copyText } from '../sentMark';
import { FD_MAX, FD_SVC, FD_TOPICS, FD_TOPIC_KEYS, FD_WHY, fdCfg, fdLen, fdLink, fdOwn, fdText, type FdCfg, type FdLang, type FdRow, type FdWhy } from '../safirFind.js';

type Tab = 'wait' | 'done' | 'sum';
const TABS: [Tab, string][] = [['wait', 'Новые'], ['done', 'Отвечено'], ['sum', 'Итоги']];
const svcName = (id: string) => FD_SVC.find((p) => p.id === id)?.n || '';
const pl = (n: number, one: string, few: string, many: string) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a > 1 && a < 5 && (b < 12 || b > 14) ? few : many; };

/** How many threads wait, for the button of the tab; nothing before the SQL. */
export function useFdCount(): [number, (n: number) => void] {
  const [n, setN] = useState(0);
  useEffect(() => { fdCount().then((x) => setN(x || 0)).catch(() => {}); }, []);
  return [n, setN];
}
const ago = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? `${m} мин` : m < 1440 ? `${Math.floor(m / 60)} ч` : `${Math.floor(m / 1440)} дн`;
};
const saidBy = (x: FdRow) => (x.by === 'Карина' ? 'ответила Карина' : `ответил ${x.by || 'Ильгиз'}`);

function Head({ x }: { x: FdRow }) {
  return <>
    <span className="h"><i className="p-th">@</i><b>{x.author}</b><time dateTime={x.at}>{ago(x.at)}</time></span>
    {x.text && <span className="t">{x.text}</span>}
    {x.tr && <small>Перевод: {x.tr}</small>}
  </>;
}

function One({ x, full, day, close, changed }: { x: FdRow; full: boolean; day: number; close: () => void; changed: (p: Partial<FdRow>) => void }) {
  const member = useContext(SfMember);
  const me = member ? 'Команда' : 'Ильгиз';
  const [text, setText] = useState(x.draft);
  const [pitch, setPitch] = useState(x.pitch);
  const [svc, setSvc] = useState(x.svc);
  const [link, setLink] = useState(x.link_on);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState('');
  const [say, setSay] = useState('');
  const url = link ? fdLink({ ...x, svc }) : '';
  const all = fdText(text, pitch, url), len = fdLen(all), over = len > FD_MAX;
  const act = async (a: 'take' | 'done' | 'skip' | 'back', p: Record<string, unknown> = {}) => {
    const r = await fdAct(x.k, a, me, p).catch(() => null);
    if (r?.ok) return true;
    setSay(!r ? 'Нет связи, попробуй ещё раз.' : r.error === 'held' ? `Эту ветку уже открыл другой человек (${r.by}). Не отвечайте дважды.` : r.error === 'state' ? `Ветка уже не ждёт ответа${r.by ? ` (${r.by})` : ''}. Обнови список.` : 'Ветки уже нет в списке.');
    return false;
  };
  const copyOpen = async () => {
    setSay('');
    // the copy starts while the page has the focus, the thread opens in the same click
    const cp = copyText(all);
    window.open(x.url, '_blank', 'noopener');
    void act('take');
    if (await cp) setCopied(true); else setSay('Не скопировалось: выдели текст и скопируй сам.');
  };
  const done = async () => { setBusy('done'); const ok = await act('done', { answer: all, link: Boolean(url), svc }); setBusy(''); if (ok) { changed({ status: 'done', answer: all, link_on: Boolean(url), svc, by: member ? 'Карина' : 'Ильгиз', done_at: new Date().toISOString(), clicks: 0 }); close(); } };
  const skip = async (no: FdWhy | '') => { setBusy('skip'); const ok = await act('skip', { no }); setBusy(''); if (ok) { changed({ status: 'skip', no }); close(); } };
  const draft = async (how: string) => { setBusy(how); setSay(''); const r = await ownOp({ act: 'fd_draft', how, text, thread: x.text }).catch(() => ({ error: 'net' }) as { error: string; text?: string }); setBusy(''); if (r.error) setSay(errText(r)); else if (r.text) { setText(r.text); setCopied(false); } };
  return (
    <div className="sfo sfc sff">
      <div className="kt-hd"><button type="button" className="link-btn" onClick={close}>‹ {x.author}</button><button type="button" className="link-btn own-x" aria-label="Закрыть" onClick={close}>×</button></div>
      <div className="own-card sfc-c n-th"><Head x={x} /><small>{x.replies ? `${x.replies} ${pl(x.replies, 'ответ', 'ответа', 'ответов')} в ветке` : 'Ответов ещё нет'} · <a href={x.url} target="_blank" rel="noopener noreferrer">открыть ›</a></small></div>
      {x.held && x.status === 'wait' && <p className="own-ok no">Ветку сейчас открыл{x.held === 'Карина' ? 'а' : ''} {x.held}: не отвечайте дважды.</p>}
      {x.why && <p className="own-card">Почему подошла: {x.why}</p>}
      <label className="sfc-lab" htmlFor="sff-a">✦ Ответ Сафира (можно править)</label>
      <textarea id="sff-a" className="own-text" rows={5} value={text} onChange={(e) => { setText(e.target.value); setCopied(false); }} />
      <div className="own-chips">{([['short', 'Короче'], ['warm', 'Теплее'], ['other', 'Другой вариант']] as const).map(([h, n]) => <button key={h} type="button" className="own-chip" disabled={!!busy || !text.trim()} onClick={() => draft(h)}>{busy === h ? 'Пишу…' : n}</button>)}</div>
      <div className="own-card">
        <div className="sff-row"><span id="sff-l">Добавить ссылку</span><button type="button" className="own-sw" role="switch" aria-checked={link} aria-labelledby="sff-l" onClick={() => { setLink(!link); setCopied(false); if (!svc) setSvc(FD_SVC[0].id); }}><i /></button></div>
        {link && <>
          <select aria-label="Сервис" className="sff-in" value={svc} onChange={(e) => { setSvc(e.target.value); setPitch(e.target.value === x.svc ? x.pitch : ''); setCopied(false); }}>{FD_SVC.map((p) => <option key={p.id} value={p.id}>{p.ic} {p.n}</option>)}</select>
          <textarea aria-label="Слова перед ссылкой" className="sff-in" rows={2} value={pitch} placeholder={x.lang === 'en' ? 'We make a free tool for this:' : 'Мы делаем для этого бесплатный сервис:'} onChange={(e) => { setPitch(e.target.value); setCopied(false); }} />
          <span className="sff-url">{url}</span>
        </>}
      </div>
      {over && <p className="own-say">{len} из {FD_MAX} знаков: сократи.</p>}
      {full && <p className="own-ok no">На сегодня хватит: уже {day} {pl(day, 'ответ', 'ответа', 'ответов')}. Больше в день похоже на спам. Ветка подождёт до завтра.</p>}
      <div className="own-foot sff-foot"><button type="button" className="p" disabled={!!busy || !text.trim() || over || full} onClick={copyOpen}>{copied ? '✓ Скопировано, вставь в ветку' : 'Скопировать и открыть ветку'}</button>
        <button type="button" disabled={!!busy || !text.trim()} onClick={done}>✓ Я ответил{member ? 'а' : ''}</button></div>
      <p className="tiny">Отвечай от имени @livingmuslimapp, не с личного аккаунта. Когда Meta одобрит право на ответы, здесь будет одна кнопка «Отправить».</p>
      {say && <p className="own-say" role="alert">{say}</p>}
      <p className="sfc-lab">Не подходит? Сафир запомнит</p>
      <div className="own-chips">{FD_WHY.map(([k, n]) => <button key={k} type="button" className="own-chip" disabled={!!busy} onClick={() => skip(k)}>{n}</button>)}</div>
    </div>
  );
}

function Rules({ s, reload, close }: { s: SafirState; reload: () => void; close: () => void }) {
  const [c, setC] = useState<FdCfg>(() => fdCfg(s.cfg.fd));
  const [own, setOwn] = useState('');
  const [say, setSay] = useState('');
  const set = async (p: Partial<FdCfg>) => { const was = c, next = fdCfg({ ...c, ...p }); setC(next); setSay(''); try { await safirCfgSet({ fd: next }); reload(); } catch { setC(was); setSay('Не сохранилось, проверь интернет.'); } };
  const flip = <X extends string>(l: X[], k: X) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]);
  const step = (k: 'day' | 'link', label: string, show: string, lo: number, hi: number) => <div className="own-card row"><span>{label}</span><span className="sff-num"><button type="button" aria-label={`${label}: меньше`} disabled={c[k] <= lo} onClick={() => set({ [k]: c[k] - 1 })}>−</button><b>{show}</b><button type="button" aria-label={`${label}: больше`} disabled={c[k] >= hi} onClick={() => set({ [k]: c[k] + 1 })}>+</button></span></div>;
  const addOwn = () => { const t = fdOwn(own); if (t.length < 3) { setSay('Напиши тему словами, хотя бы 3 буквы.'); return; } setOwn(''); void set({ own: [...c.own.filter((x) => x !== t), t] }); };
  return (
    <div className="sfo sfc sff">
      <div className="kt-hd"><b>⚙ Правила</b><button type="button" className="link-btn own-x" aria-label="Закрыть" onClick={close}>×</button></div>
      <p className="sfc-lab">Кто отправляет</p>
      <div className="own-list" role="radiogroup" aria-label="Кто отправляет">
        <button type="button" role="radio" aria-checked aria-pressed><em>✓</em><small><b>Сафир готовит, вы отправляете</b>Ни один ответ не уходит без Ильгиза или Карины.</small></button>
        <button type="button" role="radio" aria-checked={false} disabled><em /><small><b>Сафир отвечает сам</b>Появится после одобрения Meta и первых 30 ответов, отправленных почти без правок.</small></button>
      </div>
      <div className="own-card row"><span id="sff-auto">Искать самому в 9 и 17 часов</span><button type="button" className="own-sw" role="switch" aria-checked={c.auto} aria-labelledby="sff-auto" onClick={() => set({ auto: !c.auto })}><i /></button></div>
      {step('day', 'Ответов в день, не больше', String(c.day), 1, 10)}
      {step('link', 'Со ссылкой, не больше', `1 из ${c.link}`, 2, 5)}
      <p className="sfc-lab">Что ищет</p>
      <div className="kt-chips sff-wrap">{FD_TOPIC_KEYS.map((k) => <button key={k} type="button" aria-pressed={c.topics.includes(k)} onClick={() => set({ topics: flip(c.topics, k) })}>{FD_TOPICS[k].n}</button>)}
        {c.own.map((t) => <button key={t} type="button" aria-pressed aria-label={`Убрать тему ${t}`} onClick={() => set({ own: c.own.filter((x) => x !== t) })}>{t} ×</button>)}</div>
      {c.own.length < 5 && <div className="sff-add"><input aria-label="Своя тема" value={own} maxLength={60} placeholder="Своя тема, например: хадж 2027" onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addOwn(); }} /><button type="button" className="own-chip" disabled={!own.trim()} onClick={addOwn}>Добавить</button></div>}
      <div className="kt-chips sff-wrap">{([['ru', 'Русский'], ['en', 'English']] as [FdLang, string][]).map(([k, n]) => <button key={k} type="button" aria-pressed={c.langs.includes(k)} disabled={c.langs.length === 1 && c.langs[0] === k} onClick={() => set({ langs: flip(c.langs, k) })}>{n}</button>)}</div>
      {say && <p className="own-say" role="alert">{say}</p>}
      <p className="sfc-lab">Сафир всегда соблюдает</p>
      <div className="own-card sfc-never"><span>✓ пишет от имени Living Muslim, не притворяется случайным прохожим</span><span>✓ одному человеку отвечает один раз</span><span>✓ сначала польза, потом ссылка</span><span>✕ не даёт фетвы и не спорит</span><span>✕ не пишет под горем, болезнью, ссорами</span></div>
    </div>
  );
}

function Sum({ rows }: { rows: FdRow[] }) {
  const [days, setDays] = useState(7);
  const done = rows.filter((x) => x.status === 'done' && (!days || Date.parse(x.done_at || '') > Date.now() - days * 864e5));
  const linked = done.filter((x) => x.link_on);
  const clicks = linked.reduce((n, x) => n + x.clicks, 0);
  const by = [...new Set(linked.map((x) => x.svc))].map((id) => { const l = linked.filter((x) => x.svc === id); return { id, n: l.length, c: l.reduce((n, x) => n + x.clicks, 0) }; }).sort((a, b) => b.c - a.c || b.n - a.n);
  const top = Math.max(1, ...by.map((x) => x.c));
  const best = [...linked].sort((a, b) => b.clicks - a.clicks)[0];
  return <>
    <div className="kt-chips">{([[7, '7 дней'], [30, '30 дней'], [0, 'Всё время']] as [number, string][]).map(([d, n]) => <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)}>{n}</button>)}</div>
    <div className="sfs-kpi"><div><b>{done.length}</b>{pl(done.length, 'ответ', 'ответа', 'ответов')}</div><div><b>{linked.length}</b>со ссылкой</div><div><b>{clicks}</b>{pl(clicks, 'переход', 'перехода', 'переходов')}</div></div>
    {by.length > 0 && <p className="sfc-lab">Какой сервис приводит людей</p>}
    {by.map((x) => <div key={x.id} className="own-card"><div className="sff-row"><b>{svcName(x.id) || x.id}</b><span>{x.n} отв. · <b>{x.c}</b> перех.</span></div><div className="sff-bar"><i style={{ width: `${Math.round((x.c / top) * 100)}%` }} /></div></div>)}
    {best && best.clicks > 0 && <><p className="sfc-lab">Лучший ответ</p><a className="own-card sfc-c n-th" href={best.url} target="_blank" rel="noopener noreferrer"><Head x={best} /><span className="sfc-draft">{best.answer}</span><span className="sfc-tag ok">{best.clicks} {pl(best.clicks, 'переход', 'перехода', 'переходов')}</span></a></>}
    {!done.length && <p className="hq-empty">Ответов за это время нет.</p>}
    <p className="tiny">Переход = другой человек открыл нашу ссылку и посмотрел страницу. Роботы не считаются.</p>
  </>;
}

export function SafirFind({ s, reload, onCount }: { s: SafirState; reload: () => void; onCount: (n: number) => void }) {
  const member = useContext(SfMember);
  const [d, setD] = useState<FdState | null>(null);
  const [err, setErr] = useState('');
  const [tab, setTab] = useState<Tab>('wait');
  const [open, setOpen] = useState('');
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState('');
  const load = () => fdList().then((x) => { if (x) { setD(x); setErr(''); } }).catch((e) => setErr(String((e as Error).message) === 'nosql' ? 'nosql' : 'net'));
  useEffect(() => { void load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, []);
  const rows = d?.rows;
  useEffect(() => { if (rows) onCount(rows.filter((x) => x.status === 'wait').length); }, [rows]); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">{member ? 'Ветки скоро появятся: Ильгиз ещё не включил их.' : 'Веткам нужна своя таблица: запусти supabase/safir-find.sql в Supabase.'}</p>;
  if (err && !d) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={load}>Ещё раз</button></p>;
  if (!d) return <p className="tiny">Загружаю…</p>;
  const c = fdCfg(s.cfg.fd);
  if (rules) return <Rules s={s} reload={reload} close={() => setRules(false)} />;
  const cur = d.rows.find((x) => x.k === open && x.status === 'wait');
  if (cur) return <One key={cur.k} x={cur} day={c.day} full={d.today >= c.day} close={() => { setOpen(''); void load(); }} changed={(p) => setD((o) => o && { ...o, rows: o.rows.map((x) => (x.k === cur.k ? { ...x, ...p } : x)) })} />;
  const wait = d.rows.filter((x) => x.status === 'wait'), done = d.rows.filter((x) => x.status === 'done'), skip = d.rows.filter((x) => x.status === 'skip');
  const back = async (k: string) => { const r = await fdAct(k, 'back', member ? 'Команда' : 'Ильгиз').catch(() => null); if (!r?.ok) setSay('Не получилось вернуть, обнови список.'); void load(); };
  const run = async () => {
    setBusy(true); setSay('');
    const r = await ownOp<{ n?: number; looked?: number }>({ act: 'fd_run' }).catch(() => ({ error: 'net' }) as { error: string; n?: number; looked?: number });
    setBusy(false);
    setSay(r.error ? (r.error === 'notoken' ? 'Поиск ещё не подключён.' : errText(r)) : r.n ? `Новых веток: ${r.n}.` : `Просмотрел ${r.looked || 0}, подходящих новых нет. Попробуй позже.`);
    void load();
  };
  return (
    <div className="sfo sfc sff">
      <div className="kt-hd"><b>🔎 Ветки</b><button type="button" className="link-btn own-x sfc-rules" onClick={() => setRules(true)}>⚙ Правила</button></div>
      <div className="kt-chips">{TABS.map(([k, n]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setTab(k); setSay(''); }}>{n}{k === 'wait' && wait.length ? ` ${wait.length}` : ''}</button>)}</div>
      {tab === 'wait' && <>
        <div className="own-card"><span>Сегодня отправлено <b>{d.today} из {c.day}</b></span><div className="sff-bar"><i style={{ width: `${Math.min(100, Math.round((d.today / c.day) * 100))}%` }} /></div></div>
        {wait.map((x) => <button key={x.k} type="button" className="own-card sfc-c n-th" onClick={() => setOpen(x.k)}><Head x={x} /><span className="sff-tags"><span className="sfc-tag ok">✦ ответ готов</span><span className={`sfc-tag${x.link_on ? ' g' : ''}`}>{x.link_on ? `${svcName(x.svc)} · ссылка` : 'без ссылки'}</span>{x.held && <span className="sfc-tag w">открыта: {x.held}</span>}</span></button>)}
        {!wait.length && <p className="hq-empty">{d.st?.at ? 'Новых веток нет. Сафир ищет в 9 и в 17 часов.' : 'Сафир ещё не искал. Нажми «Искать», это около минуты.'}</p>}
        {say && <p className="own-ok" role="status">{say}</p>}
        <div className="own-foot"><button type="button" disabled={busy} onClick={run}>{busy ? 'Ищу и пишу ответы, 1–2 минуты…' : d.st?.at ? 'Искать ещё' : 'Искать'}</button></div>
        {d.st?.at && <p className="tiny">Последний поиск {when(d.st.at)}{d.st.looked !== undefined ? `: просмотрено ${d.st.looked}, подошло ${d.st.n || 0}` : ''}. Споры, политику и вопросы о фетвах Сафир пропускает.</p>}
      </>}
      {tab === 'done' && <>
        {done.map((x) => <div key={x.k} className="own-card sfc-c n-th"><Head x={x} /><div className="sfc-said"><p>{x.answer}</p><small>✓ {saidBy(x)}, {when(x.done_at)}{x.link_on ? ` · ${x.clicks} ${pl(x.clicks, 'переход', 'перехода', 'переходов')}` : ''}</small></div><small><a href={x.url} target="_blank" rel="noopener noreferrer">открыть ветку ›</a></small></div>)}
        {!done.length && <p className="hq-empty">Отвеченных пока нет.</p>}
        {skip.length > 0 && <><p className="sfc-lab">Не подошли</p>{skip.map((x) => <div key={x.k} className="own-card row"><span className="sff-cut">{x.author}: {x.text}</span><button type="button" className="link-btn" onClick={() => back(x.k)}>Вернуть</button></div>)}</>}
        {say && <p className="own-say" role="alert">{say}</p>}
      </>}
      {tab === 'sum' && <Sum rows={d.rows} />}
    </div>
  );
}
