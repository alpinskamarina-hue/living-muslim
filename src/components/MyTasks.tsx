// «Мои задачи» — Ильгиз's own kanban in the Штаб (17.12.2026, mockup /mnt/project-files/my-tasks approved «Утверждаю»).
// He writes tasks, plans and ideas himself; a tap on an assistant's face gives the card to that assistant at once
// (a normal team task, from 'mine'), and the card then follows the assistant's work by itself. Data: src/myTasks.ts.
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { TeamFace } from './TeamFace';
import { TaskAnswer } from './RashidInbox';
import { listen, sttAvailable, type Listening } from '../speech';
import { RS_GEN, RS_TO, rsAnswerable, rsTaskRun, rsTasksAdd, rsTasksPatch, type RsTask, type RsTo } from '../rashid';
import { TK_AGENTS, tkPath, tkWhen, tkWhere } from '../teamTasks';
import { MY_COL, MY_COLS, MY_COL_SUB, MY_TAGS, myColOf, myFit, myKhadijaPick, myLinked, myLoad, myNew, mySave, type MyCol, type MyTask } from '../myTasks';

const ROLE: Partial<Record<RsTo | 'khadija', string>> = { hakim: 'техника', rashid: 'SEO', katiba: 'блог', safir: 'соцсети', bashir: 'маркетинг', khazin: 'деньги', amin: 'почта', kutubi: 'книги', muallim: 'курсы', muhtasib: 'модерация', khabar: 'новости', khadija: 'сама решит' };
const NAME: Record<string, string> = { ...RS_TO, katiba: 'Катиба', khadija: 'Хадиджа' };
const SHE = new Set(['katiba', 'khadija']);
const VIEW_KEY = 'lm_my_view';
const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', timeZone: 'Europe/Amsterdam' }).replace('.', '') : '');

export function MyTasks({ team, reload, openRoom, onList }: { team: RsTask[]; reload: () => void; openRoom: (id: RsTo) => void; onList?: (xs: MyTask[]) => void }) {
  const [xs, setXs] = useState<MyTask[] | null>(null);
  const [err, setErr] = useState('');
  const [tag, setTag] = useState('');
  const [view, setViewS] = useState<'kb' | 'list'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'kb'; } catch { return 'kb'; } });
  const setView = (v: 'kb' | 'list') => { setViewS(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* */ } };
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<{ to: RsTo; t: string } | null>(null);
  const cur = useRef<MyTask[]>([]);

  useEffect(() => { myLoad().then((l) => { cur.current = l; setXs(l); onList?.(l); }).catch((e: Error) => setErr(e.message === 'nosql' ? 'nosql' : 'net')); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 4000); return () => clearTimeout(t); }, [toast]);

  /** Change the list here at once and save it (the server answers with what it kept). */
  const save = async (next: MyTask[]) => {
    cur.current = next; setXs(next); onList?.(next);
    try { await mySave(next); } catch { alert('Не сохранилось. Проверь интернет и попробуй ещё раз.'); }
  };
  const patch = (id: string, p: Partial<MyTask>) => {
    const now = new Date().toISOString();
    return save(cur.current.map((x) => (x.id !== id ? x : { ...x, ...p, ...(p.col && p.col !== x.col ? { moved: now, ...(p.col === 'done' ? { done: now } : {}) } : {}) })));
  };
  const add = (t: string, col: MyCol = 'idea') => { if (t.trim()) void save([myNew(t, col, tag ? { tag } : {}), ...cur.current]); };
  const remove = (id: string) => save(cur.current.filter((x) => x.id !== id));

  /** «Отдать помощнику»: a team task from this card, the assistant answers by himself right away. */
  const give = async (x: MyTask, pick: RsTo | 'khadija') => {
    const to: RsTo = pick === 'khadija' ? myKhadijaPick(x) : pick;
    let added: RsTask[] = [];
    try { added = await rsTasksAdd([{ to, t: x.t, why: [x.note, pick === 'khadija' ? 'Хадиджа передала по теме' : ''].filter(Boolean).join(' · ') }], 'mine'); } catch { alert('Не сохранилось.'); return; }
    const y = added[0] || team.find((z) => z.t === x.t && (z.st === 'ok' || z.st === 'took'));
    if (!y) { alert('Такая задача у команды уже есть.'); return; }
    await patch(x.id, { tk: y.id, to: y.to, gave: new Date().toISOString(), col: 'work' });
    setOpen(null);
    setToast({ to: y.to, t: `${NAME[y.to]} ${SHE.has(y.to) ? 'взяла' : 'взял'} задачу в работу` });
    reload();
    if (added[0] && rsAnswerable(y)) void rsTaskRun(y.id).then(() => reload());
  };
  /** «Забрать назад»: the team task is closed, the card is his again in «Сделать». */
  const takeBack = async (x: MyTask) => {
    if (x.tk) { try { await rsTasksPatch({ [x.tk]: { st: 'no', by: 'ты забрал назад в «Мои задачи»' } }); } catch { /* the card is his anyway */ } }
    await patch(x.id, { tk: undefined, to: undefined, gave: undefined, col: 'todo' });
    setOpen(null); reload();
  };
  /** Moving a card. A given card follows its assistant; it can only be closed here («Готово»). */
  const move = async (x: MyTask, col: MyCol) => {
    const y = myLinked(x, team);
    if (y && y.st !== 'done' && y.st !== 'no') {
      if (col !== 'done') return;
      try { await rsTasksPatch({ [y.id]: { st: 'done', by: 'отметил ты в «Моих задачах»' } }); } catch { /* */ }
      reload();
    }
    await patch(x.id, { col });
  };

  if (err === 'nosql') return <p className="hq-empty">«Мои задачи» почти готовы: нужно один раз запустить my-tasks.sql в Supabase.</p>;
  if (err) return <p className="hq-empty">Не загрузилось. <button type="button" className="link-btn" onClick={() => location.reload()}>Обновить</button></p>;
  if (!xs) return <p className="tiny">Загружаю твои задачи…</p>;

  const shown = xs.filter((x) => !tag || x.tag === tag);
  const by = (c: MyCol) => shown.filter((x) => myColOf(x, team) === c).sort((a, b) => (c === 'done' ? (b.done || b.moved || b.at).localeCompare(a.done || a.moved || a.at) : Number(!!b.hi) - Number(!!a.hi) || (b.moved || b.at).localeCompare(a.moved || a.at)));
  const cols = MY_COLS.map((c) => ({ c, xs: by(c) }));
  const sel = open ? xs.find((x) => x.id === open) || null : null;

  return (
    <div className="my">
      <QuickAdd onAdd={(t) => add(t)} />
      <div className="my-bar">
        <div className="my-tags">
          <button type="button" aria-pressed={!tag} onClick={() => setTag('')}>Все</button>
          {MY_TAGS.map((t) => <button key={t} type="button" aria-pressed={tag === t} onClick={() => setTag(tag === t ? '' : t)}>{t}</button>)}
        </div>
        <div className="tk-view" role="tablist" aria-label="Вид задач">
          <button type="button" role="tab" aria-selected={view === 'kb'} onClick={() => setView('kb')}>▦ Канбан</button>
          <button type="button" role="tab" aria-selected={view === 'list'} onClick={() => setView('list')}>☰ Список</button>
        </div>
      </div>
      {!xs.length && <p className="hq-empty">Здесь пока пусто, Ильгиз. Запиши первую задачу или идею строкой сверху. Идеи на будущее падают в «Идеи», а любую карточку можно отдать помощнику одним нажатием.</p>}
      {xs.length > 0 && (view === 'kb'
        ? <Board cols={cols} team={team} onOpen={setOpen} onMove={move} onGive={give} onAdd={add} />
        : <div className="my-list">{cols.map(({ c, xs: l }) => (
            <section key={c}>
              <div className="hq-sec"><span>{MY_COL[c]} · {l.length}</span></div>
              {l.length ? <Fold xs={l} max={c === 'done' ? 3 : 50} card={(x) => <Card key={x.id} x={x} team={team} onOpen={setOpen} onGive={give} compact />} /> : <p className="tk-kb-empty">Пусто</p>}
            </section>))}
          </div>)}
      <p className="tiny">Цифра на вкладке = «Сделать» + «В работе». Карточку можно перетащить мышкой или выбрать колонку внутри неё. Если Claude задаст вопрос по твоей задаче, он придёт и в «Решить».</p>
      {sel && <Sheet x={sel} team={team} close={() => setOpen(null)} patch={(p) => void patch(sel.id, p)} move={(c) => void move(sel, c)} give={(to) => void give(sel, to)} back={() => void takeBack(sel)} del={() => { if (confirm('Удалить карточку?')) { void remove(sel.id); setOpen(null); } }} openRoom={openRoom} />}
      {toast && <div className="my-toast" role="status"><TeamFace id={toast.to} size={30} />{toast.t}</div>}
    </div>
  );
}

function QuickAdd({ onAdd }: { onAdd: (t: string) => void }) {
  const [t, setT] = useState('');
  const [rec, setRec] = useState<Listening | null>(null);
  const go = () => { if (!t.trim()) return; onAdd(t); setT(''); };
  const mic = () => {
    if (rec) { rec.stop(); return; }
    const base = t ? `${t} ` : '';
    const l = listen('ru-RU', (s) => setT(base + s), (s, e) => { setRec(null); if (e) alert('Нет доступа к микрофону.'); else setT((base + s).trim()); });
    setRec(l);
  };
  return (
    <div className="my-quick">
      <div className={`my-in${rec ? ' rec' : ''}`}>
        <input value={t} maxLength={500} onChange={(e) => setT(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') go(); }} placeholder={rec ? 'Слушаю… говори' : '✎ Записать задачу или идею…'} aria-label="Новая задача" />
        {sttAvailable() && <button type="button" className="my-mic" aria-label={rec ? 'Стоп' : 'Голосом'} onClick={mic}>{rec ? '■' : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}</button>}
      </div>
      <button type="button" className="pri-btn my-add" disabled={!t.trim()} onClick={go} aria-label="Добавить">+<span> Добавить</span></button>
    </div>
  );
}

function Fold({ xs, max, card }: { xs: MyTask[]; max: number; card: (x: MyTask) => JSX.Element }) {
  const [all, setAll] = useState(false);
  const show = all ? xs : xs.slice(0, max);
  return <>{show.map(card)}{xs.length > max && <button type="button" className="link-btn tk-kb-more" onClick={() => setAll(!all)}>{all ? '▴ Свернуть' : `▾ Ещё ${xs.length - max}`}</button>}</>;
}

function Board({ cols, team, onOpen, onMove, onGive, onAdd }: { cols: { c: MyCol; xs: MyTask[] }[]; team: RsTask[]; onOpen: (id: string) => void; onMove: (x: MyTask, c: MyCol) => void; onGive: (x: MyTask, to: RsTo) => void; onAdd: (t: string, c: MyCol) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(1);
  const [over, setOver] = useState<MyCol | null>(null);
  const drag = useRef<MyTask | null>(null);
  const all = useMemo(() => cols.flatMap((c) => c.xs), [cols]);
  const go = (i: number) => { setOn(i); const el = box.current?.children[i] as HTMLElement | undefined; if (el && box.current) box.current.scrollTo({ left: el.offsetLeft - box.current.offsetLeft, behavior: 'smooth' }); };
  useEffect(() => { go(cols[1].xs.length ? 1 : cols[2].xs.length ? 2 : 0); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const onScroll = () => {
    const b = box.current;
    if (!b) return;
    const kids = [...b.children] as HTMLElement[];
    let best = 0;
    kids.forEach((el, i) => { if (Math.abs(el.offsetLeft - b.offsetLeft - b.scrollLeft) < Math.abs(kids[best].offsetLeft - b.offsetLeft - b.scrollLeft)) best = i; });
    if (best !== on) setOn(best);
  };
  const drop = (e: DragEvent, c: MyCol) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/plain'); const x = drag.current || all.find((y) => y.id === id); drag.current = null; if (x) onMove(x, c); };
  return (
    <div className="tk-kb-wrap my-kb-wrap">
      <div className="tk-kb-chips" role="tablist">
        {cols.map(({ c, xs }, i) => <button key={c} type="button" role="tab" aria-selected={on === i} className={`my-c-${c}`} onClick={() => go(i)}>{MY_COL[c]}<b>{xs.length}</b></button>)}
      </div>
      <div className="tk-kb my-kb" ref={box} onScroll={onScroll}>
        {cols.map(({ c, xs }) => (
          <section key={c} className={`tk-kb-col my-col my-c-${c}${over === c ? ' over' : ''}`} onDragOver={(e) => { e.preventDefault(); if (over !== c) setOver(c); }} onDragLeave={() => setOver((o) => (o === c ? null : o))} onDrop={(e) => drop(e, c)}>
            <header><span><b>{MY_COL[c]}</b><small>{MY_COL_SUB[c]}</small></span><em>{xs.length}</em></header>
            <Fold xs={xs} max={c === 'done' ? 3 : c === 'idea' ? 8 : 40} card={(x) => (
              <div key={x.id} draggable onDragStart={(e) => { drag.current = x; e.dataTransfer.setData('text/plain', x.id); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => { drag.current = null; setOver(null); }}>
                <Card x={x} team={team} onOpen={onOpen} onGive={onGive} />
              </div>)} />
            {!xs.length && <p className="tk-kb-empty">{c === 'done' ? 'Готовое появится здесь' : c === 'work' ? 'Отдай карточку помощнику или перетащи сюда' : 'Пусто'}</p>}
            {(c === 'idea' || c === 'todo') && <AddInCol c={c} onAdd={onAdd} />}
          </section>
        ))}
      </div>
    </div>
  );
}

function AddInCol({ c, onAdd }: { c: MyCol; onAdd: (t: string, c: MyCol) => void }) {
  const [on, setOn] = useState(false);
  const [t, setT] = useState('');
  if (!on) return <button type="button" className="my-addc" onClick={() => setOn(true)}>+ {c === 'idea' ? 'Идея' : 'Задача'}</button>;
  const go = () => { if (t.trim()) onAdd(t, c); setT(''); setOn(false); };
  return <input className="my-addin" autoFocus value={t} maxLength={500} onChange={(e) => setT(e.target.value)} onBlur={go} onKeyDown={(e) => { if (e.key === 'Enter') go(); if (e.key === 'Escape') setOn(false); }} placeholder={c === 'idea' ? 'Идея на будущее…' : 'Что сделать…'} />;
}

function Card({ x, team, onOpen, onGive, compact }: { x: MyTask; team: RsTask[]; onOpen: (id: string) => void; onGive: (x: MyTask, to: RsTo) => void; compact?: boolean }) {
  const y = myLinked(x, team);
  const col = myColOf(x, team);
  const fit = myFit(x);
  const w = y ? tkWhere(y) : null;
  const when = col === 'done' ? day(x.done || y?.done || x.moved) : x.due ? `до ${day(x.due)}` : col === 'work' ? `с ${day(x.gave || x.moved || x.at)}` : day(x.at);
  return (
    <div className={`tk-card tk-kb-card my-card my-c-${col}`} role="button" tabIndex={0} onClick={() => onOpen(x.id)} onKeyDown={(e) => { if (e.key === 'Enter') onOpen(x.id); }}>
      <span className="tk-t">{x.t}</span>
      {x.note && !compact && <span className="my-note">{x.note}</span>}
      <span className="my-meta">{x.hi && <i className="my-hi">Важно</i>}{x.tag && <i>{x.tag}</i>}<small>{when}</small></span>
      {y && x.to && <span className={`my-who ${w?.tone === 'me' ? 'me' : col === 'done' ? 'ok' : ''}`}><TeamFace id={x.to} size={22} />{NAME[x.to]}: {(y.ans && y.st !== 'no' && !y.pr && w?.tone !== 'me' ? `${y.st === 'done' && y.res ? '' : 'ответил: '}${y.st === 'done' && y.res ? y.res : y.ans.split('\n').find((l) => l.trim()) || ''}` : w?.t || '').replace(/^[⏱✋✓]\s*/, '').replace(/\*\*/g, '').slice(0, 110)}</span>}
      {!y && col !== 'done' && !compact && (
        <span className="my-give" onClick={(e) => e.stopPropagation()}>
          {fit.map((id) => <button key={id} type="button" title={`Отдать: ${NAME[id]}`} aria-label={`Отдать ${RS_GEN[id]}`} onClick={() => onGive(x, id)}><TeamFace id={id} size={24} /></button>)}
          <button type="button" className="my-plus" onClick={() => onOpen(x.id)}>+</button>{fit.length ? 'Отдать' : 'Отдать помощнику'}
        </span>
      )}
    </div>
  );
}

function Sheet({ x, team, close, patch, move, give, back, del, openRoom }: { x: MyTask; team: RsTask[]; close: () => void; patch: (p: Partial<MyTask>) => void; move: (c: MyCol) => void; give: (to: RsTo | 'khadija') => void; back: () => void; del: () => void; openRoom: (id: RsTo) => void }) {
  const [t, setT] = useState(x.t);
  const [note, setNote] = useState(x.note || '');
  const [busy, setBusy] = useState('');
  const y = myLinked(x, team);
  const col = myColOf(x, team);
  const live = y && y.st !== 'done' && y.st !== 'no';
  const fit = myFit({ ...x, t, note });
  const keep = () => { if (t.trim() && (t !== x.t || note !== (x.note || ''))) patch({ t: t.trim(), note: note.trim() || undefined }); };
  const shut = () => { keep(); close(); };
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') shut(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); });
  return (
    <div className="my-dim" onClick={shut}>
      <div className="my-sheet" role="dialog" aria-label="Задача" onClick={(e) => e.stopPropagation()}>
        <div className="my-grab" />
        <textarea className="my-f big" rows={2} value={t} maxLength={500} onChange={(e) => setT(e.target.value)} onBlur={keep} disabled={!!live} />
        {(!live || note) && <textarea className="my-f" rows={3} value={note} maxLength={1500} onChange={(e) => setNote(e.target.value)} onBlur={keep} placeholder="Заметка: подробности, ссылки, мысли (необязательно)" disabled={!!live} />}
        {!live && <>
          <small className="my-lbl">Колонка</small>
          <div className="tk-view my-seg">{MY_COLS.map((c) => <button key={c} type="button" aria-selected={col === c} onClick={() => move(c)}>{MY_COL[c]}</button>)}</div>
          <div className="my-tags">
            {MY_TAGS.map((g) => <button key={g} type="button" aria-pressed={x.tag === g} onClick={() => patch({ tag: x.tag === g ? undefined : g })}>{g}</button>)}
            <button type="button" className="hi" aria-pressed={!!x.hi} onClick={() => patch({ hi: !x.hi })}>Важно</button>
            <label className="my-due">Срок <input type="date" value={x.due?.slice(0, 10) || ''} onChange={(e) => patch({ due: e.target.value || undefined })} /></label>
          </div>
        </>}
        {y && x.to ? <>
          <div className="my-who big"><TeamFace id={x.to} size={30} /><b>{NAME[x.to] === 'Катиба' ? 'Марьям Катиба' : NAME[x.to]}</b> · {live ? 'в работе' : y.st === 'done' ? 'сделано' : 'не надо'}</div>
          <div className="tk-path">
            {tkPath(y).map((s, i) => <p key={i} className={s.k}><b>{s.t}</b>{s.sub && <span> · {s.sub}</span>}<small>{s.at ? tkWhen(s.at) : s.k === 'next' ? 'дальше' : ''}</small></p>)}
          </div>
          {y.ans && <TaskAnswer x={y} />}
          <div className="kt-acts tk-acts">
            {live && rsAnswerable(y) && !y.pr && <button type="button" disabled={!!busy} onClick={async () => { setBusy('run'); await rsTaskRun(y.id, !!y.ans); setBusy(''); }}>{busy === 'run' ? 'Отвечает…' : y.ans ? 'Спросить ещё раз' : 'Ответить сейчас'}</button>}
            <button type="button" onClick={() => { close(); openRoom(x.to!); }}>{SHE.has(x.to) ? 'Написать ей' : 'Написать ему'}</button>
            {live && <button type="button" onClick={back}>Забрать назад</button>}
            {!live && col !== 'done' && <button type="button" className="p" onClick={() => move('done')}>Готово ✓</button>}
          </div>
        </> : col !== 'done' && <>
          <small className="my-lbl">Отдать помощнику</small>
          <div className="my-team">
            {[...TK_AGENTS, 'khadija' as const].map((id) => (
              <button key={id} type="button" className={fit.includes(id as RsTo) ? 'rec' : ''} disabled={!t.trim()} onClick={() => { keep(); give(id); }}>
                <TeamFace id={id} size={40} /><b>{NAME[id]}</b><small>{ROLE[id]}</small>
              </button>
            ))}
          </div>
          <p className="my-tip">{fit.length ? `Золотом — кого советую по теме. ` : ''}Не знаешь кому — нажми Хадиджу, она передаст подходящему.</p>
        </>}
        <div className="my-foot">
          <button type="button" className="link-btn" onClick={del}>Удалить</button>
          <span>создано {day(x.at)}</span>
          <button type="button" className="ghost-btn" onClick={shut}>Закрыть</button>
        </div>
      </div>
    </div>
  );
}
