// «Штаб» → Кутуби · библиотекарь (09.12.2026, mockup /mnt/project-files/books-agent approved, the name chosen by Ильгиз).
// Hire, «Книги» (what waits for the owner with the buttons of its rights, the shelves «Для всех» and «Только мне»),
// «Источники» (Telegram through our bot: link the owner's chat, the channels and groups he turned on; open libraries),
// «Поиск» (weekly search tasks and «Найти сейчас»), «Спросить». Data: src/kutubi.ts, server: api/_kutubi.js.
// Rights: books from Telegram always wait; «Для всех» only for a free book or with the publisher's permission.
import { useEffect, useState } from 'react';
import { TeamFace } from './TeamFace';
import { AgentAsk } from './AgentAsk';
import { ProgBar } from './Prog';
import { runEnd, runSet, useRuns } from '../hqRun';
import {
  KB_AGES, KB_AUD, KB_DOW, KB_LIBS, KB_LIC, KB_SRC, KB_TOPIC, KB_TOPICS, kbMb, kbWaiting, kutubiAct, kutubiCfgSet, kutubiEdit, kutubiLoad, kutubiOp,
  type KbAge, type KbAud, type KbBook, type KbTopic, type KbCfg, type KbTask, type KutubiState,
} from '../kutubi';

export interface KbCard { key: string; tag: [string, string]; rank: number; node: JSX.Element }
/** Books that wait for the owner, for «Решить». */
export function kutubiCards(s: KutubiState | null, reload: () => void): KbCard[] {
  if (!s?.cfg?.hired) return [];
  return kbWaiting(s).slice(0, 12).map((b) => ({ key: `kb${b.id}`, tag: ['книга', 'q'] as [string, string], rank: 5, node: <BookCard b={b} reload={reload} /> }));
}
/** What he did by himself in the last day, for «Сделали сами». */
export function kutubiDone(s: KutubiState | null): string[] {
  if (!s?.cfg?.hired) return [];
  const day = (s.books ?? []).filter((b) => b.status === 'ok' && b.shelf === 'all' && b.src !== 'tg' && Date.parse(b.created) > Date.now() - 86400000);
  return day.length ? [`Кутуби поставил на полку для всех: ${day.map((b) => `«${b.title}»`).join(', ')}`] : [];
}

const errText = (r: { error?: string; text?: string }) =>
  r.text || (r.error === 'nosecret' ? 'На сервере нет PUSH_SECRET.' : r.error === 'owner' ? 'Это может только владелец.' : r.error === 'net' ? 'Нет связи.' : `Не получилось: ${r.error}`);
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('ru-RU', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

function Cover({ b }: { b: Pick<KbBook, 'title' | 'genre'> }) {
  return <span className={`ktb-cover g-${b.genre}`}>{(b.title || '?').slice(0, 22)}</span>;
}

/** One book: what it is, its rights and the buttons its rights allow. */
export function BookCard({ b, reload }: { b: KbBook; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [sure, setSure] = useState(false);
  const act = async (a: 'mine' | 'all' | 'off' | 'back', perm = false) => {
    setBusy(a); setMsg('');
    try {
      const r = await kutubiAct(b.id, a, perm);
      if (r.r === 'lic') setMsg('Для всех только свободная книга или с разрешением издателя.');
      else if (r.r === 'pirate') setMsg('Пиратскую книгу для всех ставить нельзя.');
      else reload();
    } catch { setMsg('Не сохранилось. Проверь интернет.'); }
    setBusy('');
  };
  const find = async () => {
    setBusy('find'); setMsg('');
    const r = await kutubiOp<{ books?: KbBook[]; say?: string }>({ act: 'find', q: [b.title, b.author].filter(Boolean).join(' '), n: 2 });
    setBusy('');
    if (r.error) { setMsg(errText(r)); return; }
    setMsg(r.books?.length ? `Нашёл свободных: ${r.books.length}. Они ниже в списке.` : r.say || 'Свободного варианта не нашёл.');
    reload();
  };
  const [lic, tone] = KB_LIC[b.lic];
  return (
    <div className="ktb-book">
      <Cover b={b} />
      <div className="ktb-b">
        <b className="ktb-t">{b.title || 'Без названия'}</b>
        <small>{[b.author, b.year].filter(Boolean).join(', ') || 'автор не указан'} · {b.src === 'tg' ? `Telegram${b.tg?.title ? `: «${b.tg.title}»` : ''}` : KB_SRC[b.src]}{b.file?.kind ? ` · ${b.file.kind.toUpperCase()} ${kbMb(b.file.size)}` : ''}</small>
        {b.about && <p>{b.about}</p>}
        <span className={`ktb-lic ${tone}`}>{lic}{b.lic_why ? `: ${b.lic_why}` : ''}</span>
        {b.status === 'wait' && (
          <div className="ktb-acts">
            {b.lic === 'free' && <button type="button" className="p" disabled={!!busy} onClick={() => act('all')}>Для всех</button>}
            <button type="button" className={b.lic === 'free' ? '' : 'p'} disabled={!!busy} onClick={() => act('mine')}>Только мне</button>
            {b.lic === 'ask' && <button type="button" disabled={!!busy} onClick={find}>{busy === 'find' ? 'Ищу…' : 'Найти свободный'}</button>}
            {b.lic === 'ask' && !sure && <button type="button" disabled={!!busy} onClick={() => setSure(true)}>Есть разрешение</button>}
            <button type="button" className="n" disabled={!!busy} onClick={() => act('off')}>Отклонить</button>
          </div>
        )}
        {sure && b.status === 'wait' && (
          <div className="bs-warn">Ставлю для всех, только если у нас есть письменное разрешение издателя или автора. <div className="ktb-acts"><button type="button" className="p" onClick={() => act('all', true)}>Да, разрешение есть</button><button type="button" className="n" onClick={() => setSure(false)}>Отмена</button></div></div>
        )}
        {b.status === 'ok' && (
          <div className="ktb-acts">
            <span className="ktb-on">{b.shelf === 'all' ? '✓ на полке для всех' : '✓ только у тебя'}</span>
            {b.file?.url && <a className="link-btn" href={b.file.url} target="_blank" rel="noreferrer">Файл</a>}
            {b.link && <a className="link-btn" href={b.link} target="_blank" rel="noreferrer">Источник</a>}
            <button type="button" className="link-btn" disabled={!!busy} onClick={() => act('back')}>Убрать с полки</button>
          </div>
        )}
        {b.status === 'off' && <div className="ktb-acts"><span className="ktb-off">✕ отклонена</span><button type="button" className="link-btn" disabled={!!busy} onClick={() => act('back')}>Вернуть</button></div>}
        {msg && <p className="tiny" role="status">{msg}</p>}
      </div>
    </div>
  );
}

// ===== «По полкам»: Кутуби sorts the books (для кого, тема, возраст, чистое название), the owner checks =====
function SortEdit({ b, onDone }: { b: KbBook; onDone: () => void }) {
  const [t, setT] = useState(b.title);
  const [au, setAu] = useState(b.author);
  const [aud, setAud] = useState<KbAud[]>(b.aud ?? []);
  const [topic, setTopic] = useState<KbTopic>((b.topic || 'other') as KbTopic);
  const [age, setAge] = useState<KbAge>(b.age ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await kutubiEdit(b.id, { title: t.trim() || b.title, author: au.trim(), aud, topic, age: aud.includes('kids') ? age : '' }); onDone(); } finally { setBusy(false); }
  };
  const flip = (a: KbAud) => setAud(aud.includes(a) ? aud.filter((x) => x !== a) : [...aud.filter((x) => !(a === 'kids' && x === 'spouses') && !(a === 'spouses' && x === 'kids')), a]);
  return (
    <div className="ktb-edit">
      <label>Название<input value={t} onChange={(e) => setT(e.target.value)} /></label>
      <label>Автор<input value={au} onChange={(e) => setAu(e.target.value)} /></label>
      <div className="ktb-aud">{(Object.keys(KB_AUD) as KbAud[]).map((a) => <button type="button" key={a} aria-pressed={aud.includes(a)} onClick={() => flip(a)}>{KB_AUD[a]}</button>)}</div>
      <label>Полка<select value={topic} onChange={(e) => setTopic(e.target.value as KbTopic)}>{KB_TOPICS.map((x) => <option key={x} value={x}>{KB_TOPIC[x]}</option>)}</select></label>
      {aud.includes('kids') && <label>Возраст<select value={age} onChange={(e) => setAge(e.target.value as KbAge)}><option value="">любой</option>{KB_AGES.map((x) => <option key={x} value={x}>{x.replace('-', '–')} лет</option>)}</select></label>}
      <button type="button" className="pri-btn" disabled={busy} onClick={() => void save()}>{busy ? '…' : 'Сохранить'}</button>
    </div>
  );
}

function Sorting({ s, reload }: { s: KutubiState; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [edit, setEdit] = useState<number | null>(null);
  const check = s.books.filter((b) => b.status !== 'off' && b.sorted && !b.fixed);
  const un = s.n.unsorted ?? s.books.filter((b) => b.status !== 'off' && !b.sorted && !b.fixed).length;
  // a few books per call, so the owner sees it going: «Раскладываю… 12 из 28». The run lives in src/hqRun.ts, so
  // «Идёт сейчас» in the Штаб header keeps it when the owner leaves the room (09.12.2026, шаг 3 прогресса).
  const run = useRuns().find((r) => r.id === 'kutubi-sort');
  const sort = async () => {
    let done = 0;
    const all = un;
    const step = (sub?: string) => runSet({ id: 'kutubi-sort', agent: 'kutubi', t: 'Кутуби раскладывает книги по полкам', sub, n: done, of: all });
    setBusy('');
    step();
    for (let i = 0; i < 20; i++) {
      const r = await kutubiOp<{ n?: number; left?: number; error?: string; last?: string }>({ act: 'sort', max: 6 }).catch(() => ({ n: 0, left: undefined, error: 'net', last: undefined }));
      if (r.error || !r.n) { runEnd('kutubi-sort'); setBusy(done ? `Разложил ${done}. Остальные не получилось, нажми ещё раз.` : 'Не получилось разложить, нажми ещё раз через минуту.'); break; }
      done += r.n;
      reload();
      if (!r.left) { runEnd('kutubi-sort'); setBusy(`✓ Разложил ${done}. Проверь ниже.`); break; }
      step(r.last ? `последняя: «${r.last}»` : undefined);
    }
    runEnd('kutubi-sort');
  };
  const okAll = async () => { setBusy('…'); try { await kutubiEdit(0, { ok: true }); setBusy(''); reload(); } catch { setBusy('Не вышло'); } };
  if (!un && !check.length) return null;
  return (
    <div className="ktb-sort">
      <div className="hq-sec"><span>По полкам</span>{check.length > 0 && <i>{check.length}</i>}</div>
      {run ? <ProgBar frac={(run.n ?? 0) / Math.max(1, run.of ?? 1)} left={`Раскладываю… ${run.n ?? 0} из ${run.of ?? 0} книг`} cls="ktb-prog" />
        : un > 0 && <button type="button" className="pri-btn" onClick={() => void sort()}>Разложить по полкам · {un}</button>}
      {run?.sub && <p className="tiny">{run.sub}</p>}
      {busy && !run && <p className="tiny">{busy}</p>}
      {check.map((b) => (
        <div key={b.id} className="ktb-sorted">
          <div>
            {b.orig && b.orig !== b.title && <s>{b.orig}</s>}
            <b>{b.title}</b>
            <small>{[b.author, (b.aud ?? []).map((a) => KB_AUD[a]).join(', ') || 'всем', b.topic ? KB_TOPIC[b.topic as KbTopic] : '', b.age ? `${b.age.replace('-', '–')} лет` : ''].filter(Boolean).join(' · ')}</small>
          </div>
          <button type="button" className="link-btn" onClick={() => setEdit(edit === b.id ? null : b.id)}>{edit === b.id ? 'Закрыть' : 'Изменить'}</button>
          {edit === b.id && <SortEdit b={b} onDone={() => { setEdit(null); reload(); }} />}
        </div>
      ))}
      {check.length > 0 && <button type="button" className="ghost-btn" disabled={!!run || busy === '…'} onClick={() => void okAll()}>✓ Всё верно</button>}
    </div>
  );
}

// ===== «Книги» =====
function Books({ s, reload }: { s: KutubiState; reload: () => void }) {
  const [shelf, setShelf] = useState<'all' | 'mine' | 'off'>('all');
  const wait = kbWaiting(s);
  const list = s.books.filter((b) => (shelf === 'off' ? b.status === 'off' : b.status === 'ok' && b.shelf === shelf));
  return (
    <>
      <div className="kh-kv"><div><b>{s.n.all}</b>для всех</div><div><b>{s.n.mine}</b>только мне</div><div><b>{s.n.wait}</b>ждут тебя</div></div>
      <Sorting s={s} reload={reload} />
      {wait.length > 0 && <><div className="hq-sec"><span>Ждут тебя</span><i>{wait.length}</i></div>{wait.map((b) => <BookCard key={b.id} b={b} reload={reload} />)}</>}
      <div className="hk-tabs ktb-shelves">
        <button type="button" aria-pressed={shelf === 'all'} onClick={() => setShelf('all')}>Для всех · {s.n.all}</button>
        <button type="button" aria-pressed={shelf === 'mine'} onClick={() => setShelf('mine')}>Только мне · {s.n.mine}</button>
        <button type="button" aria-pressed={shelf === 'off'} onClick={() => setShelf('off')}>Отклонено</button>
      </div>
      {list.length ? list.map((b) => <BookCard key={b.id} b={b} reload={reload} />) : <p className="hq-empty">{shelf === 'all' ? 'Здесь будут книги, которые видят все в «Книги» → «Библиотека Living Muslim».' : shelf === 'mine' ? 'Здесь книги, которые видишь только ты в своём разделе «Книги».' : 'Отклонённых нет.'}</p>}
      <p className="tiny">Полка «Для всех» видна каждому в приложении: Книги → «Библиотека Living Muslim». «Только мне» видишь только ты там же.</p>
    </>
  );
}

// ===== «Источники»: Telegram and the open libraries =====
function Sources({ s, reload }: { s: KutubiState; reload: () => void }) {
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState('');
  const c = s.cfg;
  const libs = { gut: true, ol: true, ws: true, ...(c.libs || {}) };
  const chats = Object.entries(s.tg?.chats || {}).filter(([, x]) => !x.gone);
  const bot = s.tg?.bot || 'Living_muslim_bot';
  const doLink = async () => {
    setBusy('link'); setMsg('');
    const r = await kutubiOp<{ url?: string }>({ act: 'link' });
    setBusy('');
    if (r.error) { setMsg(errText(r)); return; }
    setLink(r.url || '');
    if (r.url) window.open(r.url, '_blank', 'noopener');
  };
  const check = async () => {
    setBusy('hook'); setMsg('');
    const r = await kutubiOp<{ ok?: boolean; pending?: number; err?: string }>({ act: 'hook' });
    setBusy('');
    setMsg(r.error ? errText(r) : r.ok ? `Связь с Telegram есть ✓${r.err ? ` Последняя ошибка: ${r.err}` : ''}` : 'Telegram пока шлёт не к Кутуби. Нажми «Подключить Telegram» ещё раз.');
    reload();
  };
  const set = async (p: Parameters<typeof kutubiCfgSet>[0]) => { try { await kutubiCfgSet(p); reload(); } catch { setMsg('Не сохранилось.'); } };
  return (
    <>
      <div className="hq-sec"><span>Telegram</span><i>{s.tg?.linked ? 'подключён ✓' : 'не подключён'}</i></div>
      <div className="ktb-step"><span className={`n${s.tg?.linked ? ' ok' : ''}`}>1</span><div><b>Открой бота и нажми «Старт»</b>
        {s.tg?.linked
          ? <>Бот знает тебя{s.tg.owner?.name ? ` (${s.tg.owner.name})` : ''}. Присылай или пересылай ему книги: PDF, EPUB, TXT до 20 МБ. Можно просто написать, какие книги найти.<div className="ktb-acts"><a className="link-btn" href={`https://t.me/${bot}`} target="_blank" rel="noreferrer">Открыть @{bot}</a><button type="button" className="link-btn" disabled={!!busy} onClick={check}>{busy === 'hook' ? 'Проверяю…' : 'Проверить связь'}</button></div></>
          : <>Ссылка привяжет бота к тебе. Чужим людям он книги не принимает.<div className="ktb-acts"><button type="button" className="p" disabled={!!busy} onClick={doLink}>{busy === 'link' ? 'Готовлю ссылку…' : 'Подключить Telegram'}</button></div>{link && <p className="tiny">Если Telegram не открылся: <a href={link} target="_blank" rel="noreferrer">{link}</a>. Нажми там «Старт», потом обнови эту страницу.</p>}</>}
      </div></div>
      <div className="ktb-step"><span className={`n${chats.some(([, x]) => x.on) ? ' ok' : ''}`}>2</span><div><b>Свой канал или группа с книгами</b>Добавь @{bot} туда админом. Публиковать ему не нужно, только читать. Бот спросит тебя, брать ли оттуда книги.</div></div>
      <div className="ktb-step"><span className="n">3</span><div><b>Чужой канал</b>Бот сам туда войти не может. Нужную книгу просто перешли ему.</div></div>
      {chats.length > 0 && <div className="hq-sec"><span>Подключённые чаты</span><i>{chats.length}</i></div>}
      {chats.map(([id, x]) => (
        <div key={id} className="ktb-src">
          <span className="ic tg">✈</span>
          <span className="hq-t"><b>{x.title || id}</b><small>{x.type === 'channel' ? 'канал' : 'группа'} · {x.on ? 'беру новые книги' : 'не беру'}</small></span>
          <button type="button" className={`ktb-sw${x.on ? ' on' : ''}`} aria-pressed={x.on} aria-label={x.on ? 'Не брать книги отсюда' : 'Брать книги отсюда'} onClick={() => set({ chat: { id, on: !x.on } })} />
        </div>
      ))}
      <p className="bs-warn">Файл до 20 МБ бот забирает сам: так устроен Telegram. Книгу больше загрузи в приложении вручную (Книги → «+ Добавить книгу»). Книги из Telegram всегда ждут твоей кнопки.</p>
      {s.tg?.linked && <button type="button" className="link-btn" onClick={() => { if (confirm('Отвязать Telegram? Бот перестанет принимать от тебя книги, пока не подключишь снова.')) void set({ unlink: true }); }}>Отвязать Telegram</button>}
      <div className="hq-sec"><span>Открытые библиотеки</span></div>
      {KB_LIBS.map((l) => (
        <div key={l.k} className="ktb-src">
          <span className={`ic l-${l.k}`}>{l.n.slice(0, 1)}</span>
          <span className="hq-t"><b>{l.n}</b><small>{l.d}</small></span>
          <button type="button" className={`ktb-sw${libs[l.k] ? ' on' : ''}`} aria-pressed={libs[l.k]} aria-label={l.n} onClick={() => set({ libs: { ...libs, [l.k]: !libs[l.k] } })} />
        </div>
      ))}
      <p className="tiny">Отсюда Кутуби берёт только книги без авторских прав. Сайты издательств и магазины он не трогает.</p>
      {msg && <p className="tiny" role="status">{msg}</p>}
    </>
  );
}

// ===== «Поиск»: the owner's search tasks and «Найти сейчас» =====
const newId = () => Math.random().toString(36).slice(2, 8);
function Search({ s, reload }: { s: KutubiState; reload: () => void }) {
  const tasks = s.cfg.tasks ?? [];
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');
  const [t, setT] = useState('');
  const [dow, setDow] = useState(1);
  const [n, setN] = useState(3);
  const save = async (list: KbTask[]) => { try { await kutubiCfgSet({ tasks: list }); reload(); } catch { setMsg('Не сохранилось.'); } };
  const find = async () => {
    const x = q.trim();
    if (!x) return;
    setBusy('find'); setMsg('');
    const r = await kutubiOp<{ books?: KbBook[]; say?: string }>({ act: 'find', q: x, n: 3 });
    setBusy('');
    if (r.error) { setMsg(errText(r)); return; }
    setMsg(r.books?.length ? `${r.say || 'Нашёл'}: ${r.books.map((b) => `«${b.title}»`).join(', ')}. Смотри во вкладке «Книги».` : r.say || 'Ничего свободного не нашёл.');
    setQ(''); reload();
  };
  const runTask = async (x: KbTask) => {
    setBusy(x.id); setMsg('');
    const r = await kutubiOp<{ books?: KbBook[]; say?: string }>({ act: 'task', id: x.id });
    setBusy('');
    setMsg(r.error ? errText(r) : r.books?.length ? `«${x.t}»: нашёл ${r.books.length}.` : r.say || 'Ничего нового не нашёл.');
    reload();
  };
  return (
    <>
      <div className="hq-sec"><span>Найти сейчас</span></div>
      <form className="bs-add ktb-now" onSubmit={(e) => { e.preventDefault(); void find(); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Например: книги про воспитание детей в исламе" maxLength={200} />
        <button type="submit" className="ghost-btn" disabled={!q.trim() || !!busy}>{busy === 'find' ? 'Ищу…' : 'Найти'}</button>
      </form>
      <p className="tiny">Ищет до 3 свободных книг в открытых библиотеках. То же можно написать боту в Telegram.</p>
      <div className="hq-sec"><span>Задачи по расписанию</span><i>{tasks.length}</i></div>
      {tasks.map((x) => (
        <div key={x.id} className="ktb-task">
          <span className="hq-t"><b>{x.t}</b><small>{x.dow == null ? 'каждый день' : `каждый ${KB_DOW[x.dow]}`} в 09:00 · до {x.n} книг</small></span>
          <button type="button" className="link-btn" disabled={!!busy} onClick={() => runTask(x)}>{busy === x.id ? 'Ищу…' : 'Сейчас'}</button>
          <button type="button" className={`ktb-sw${x.on !== false ? ' on' : ''}`} aria-pressed={x.on !== false} aria-label="Включить задачу" onClick={() => save(tasks.map((y) => (y.id === x.id ? { ...y, on: y.on === false } : y)))} />
          <button type="button" className="link-btn" onClick={() => save(tasks.filter((y) => y.id !== x.id))}>Убрать</button>
        </div>
      ))}
      {tasks.length === 0 && <p className="hq-empty">Задач пока нет. Например: «сира и история», каждый понедельник, 3 книги.</p>}
      <form className="ktb-newtask" onSubmit={(e) => { e.preventDefault(); const x = t.trim(); if (!x) return; void save([...tasks, { id: newId(), t: x.slice(0, 120), n, dow, on: true }].slice(-10)); setT(''); }}>
        <input value={t} onChange={(e) => setT(e.target.value)} placeholder="Тема: например, «сира и история»" maxLength={120} />
        <div className="hq-tri">{[1, 3, 5].map((d) => <button key={d} type="button" aria-pressed={dow === d} onClick={() => setDow(d)}>{KB_DOW[d]}</button>)}</div>
        <div className="hq-tri">{[1, 3, 5].map((k) => <button key={k} type="button" aria-pressed={n === k} onClick={() => setN(k)}>{k} кн.</button>)}</div>
        <button type="submit" className="ghost-btn" disabled={!t.trim()}>Добавить задачу</button>
      </form>
      {s.st?.last && <p className="tiny">Последний поиск: {when(s.st.last)}{s.st.last_say ? `. ${s.st.last_say}` : ''}</p>}
      {msg && <p className="tiny" role="status">{msg}</p>}
    </>
  );
}

function Hire({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="amn-connect">
      <div className="amn-hire ktb-hire">
        <TeamFace id="kutubi" size={64} />
        <h3>Кутуби · библиотекарь</h3>
        <p>От «кутуб» — книги. Принимает книги из твоего Telegram, ищет свободные в открытых библиотеках, проверяет права и ставит на полку «Книги».</p>
      </div>
      <div className="amn-can"><b className="ok">✓ Умеет</b>книги из Telegram через нашего бота · поиск в Викитеке, Internet Archive и Project Gutenberg · проверка прав · полки «Только мне» и «Для всех» · пересказ ИИ уже есть в «Книгах»<br /><b className="no">✕ Не делает</b>не берёт пиратские каналы · платные книги для всех не ставит · книги из Telegram без тебя не ставит</div>
      <button type="button" className="pri-btn big-btn ktb-btn" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await kutubiCfgSet({ hired: true, libs: { gut: true, ol: true, ws: true }, trust: { lib: 'report' } }); onDone(); } catch (e) { alert(String((e as Error).message) === 'nosql' ? 'Сначала нужно запустить kutubi.sql в Supabase.' : 'Не получилось. Проверь интернет.'); }
        setBusy(false);
      }}>{busy ? 'Нанимаю…' : 'Нанять Кутуби'}</button>
      <p className="tiny">После найма подключи Telegram во вкладке «Источники». Это одна ссылка.</p>
    </div>
  );
}

export function AdminKutubi({ onChange }: { onChange?: () => void }) {
  const [s, setS] = useState<KutubiState | null>(null);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'books' | 'src' | 'find' | 'ask'>('books');
  const reload = () => { kutubiLoad(60).then((x) => { setS(x); setErr(''); }).catch((e) => setErr(String(e.message) === 'nosql' ? 'nosql' : 'net')); onChange?.(); };
  useEffect(() => { reload(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (err === 'nosql') return <p className="tiny hk-warn">Кутуби нужна своя таблица: запусти supabase/kutubi.sql в Supabase.</p>;
  if (err) return <p className="tiny">Нет связи. <button type="button" className="link-btn" onClick={reload}>Ещё раз</button></p>;
  if (!s) return <p className="tiny">Загружаю…</p>;
  if (!s.cfg?.hired) return <Hire onDone={reload} />;
  const w = s.n.wait;
  return (
    <div className="kh-room ktb-room">
      <div className="hk-tabs">
        <button type="button" aria-pressed={view === 'books'} onClick={() => setView('books')}>Книги{w ? ` · ${w}` : ''}</button>
        <button type="button" aria-pressed={view === 'src'} onClick={() => setView('src')}>Источники{s.tg?.linked ? '' : ' · !'}</button>
        <button type="button" aria-pressed={view === 'find'} onClick={() => setView('find')}>Поиск</button>
        <button type="button" aria-pressed={view === 'ask'} onClick={() => setView('ask')}>Спросить</button>
      </div>
      {!s.tg?.linked && view !== 'src' && <p className="bs-warn">Telegram ещё не подключён. <button type="button" className="link-btn" onClick={() => setView('src')}>Подключить</button></p>}
      {s.cfg.off && <p className="tiny">⏸ На паузе: не ищет и не принимает книги.</p>}
      {view === 'books' && <Books s={s} reload={reload} />}
      {view === 'src' && <Sources s={s} reload={reload} />}
      {view === 'find' && <Search s={s} reload={reload} />}
      {view === 'ask' && <AgentAsk agent="kutubi" />}
    </div>
  );
}

/** The trust rows of «Правила» (OwnerHQ Rules). */
export function kutubiRules(c: KbCfg, set: (p: KbCfg) => Promise<unknown>) {
  return [
    { label: 'Свободная книга из библиотеки → полка «Для всех»', value: c.trust?.lib ?? 'report', opts: [['ask', 'Спрашивать'], ['report', 'Сам с отчётом'], ['self', 'Сам']] as [string, string][], set: async (v: string) => { await set({ trust: { ...(c.trust || {}), lib: v as 'ask' | 'report' | 'self' } }); }, note: 'Только книги без авторских прав из Викитеки, Internet Archive и Project Gutenberg.' },
    { label: 'Книга из Telegram', fixed: 'Всегда спрашивать: «Только мне», «Для всех» или «Отклонить»' },
    { label: 'Платная книга или права неясны', fixed: 'Только тебе или для всех после твоего «Есть разрешение»' },
    { label: 'Пересказ глав', fixed: 'В «Книгах» как раньше: «С пересказом ИИ» при добавлении на полку' },
  ];
}
