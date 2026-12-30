// «Штаб» → «Стратегия» (28.12.2026, mockup /mnt/project-files/ai-strategy approved «Утверждаю»): overview, a direction, a point,
// the month's review and the whole plan by stages. Data and rules: src/strategy.ts. The open screen is ?st= in the address,
// so «назад» on the phone works and a link to one point can be sent.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { TeamFace } from './TeamFace';
import { TaskAnswer } from './RashidInbox';
import { listen, sttAvailable, type Listening } from '../speech';
import { rashidLoad, RS_TO, rsAnswerable, rsTaskRun, rsTasksAdd, rsTasksAnswer, rsTasksPatch, rsTasksStart, type RashidState, type RsTask, type RsTo } from '../rashid';
import { tkPrevUrl, tkReady, tkWhere } from '../teamTasks';
import {
  MAX_WORK, ST_ALL, ST_DIRS, ST_DOC, ST_PILL, ST_STAGES, ST_WHO, stAsks, stBefore, stByDue, stDay, stDir, stDone, stDue, stFinished, stGoes, stItem, stLastMonth, stLoad, stMark, stMissing,
  stMonthName, stNums, stOpen, stParse, stParts, stReviewTask, stSave, stStage, stState, stSync, stTasks, stTeam, stToday, stWhen, type StData, type StItem, type StMark, type StMonth, type StNum, type StSt,
} from '../strategy';

const now = () => new Date().toISOString();
/** Only Ильгиз can do it: his part done = the point done, and there is nothing to give away. */
const onlyHis = (x: StItem) => x.who.every((w) => w === 'ilgiz');
const his = (x: StItem): Partial<StMark> => ({ me: stToday(), ...(onlyHis(x) ? { done: stToday() } : {}) });
const min = (n: number) => `${n} ${n % 10 === 1 && n !== 11 ? 'минута' : n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20) ? 'минуты' : 'минут'}`;
const who = (x: StItem) => x.who.map((w) => (w === 'ilgiz' ? 'ты' : ST_WHO[w])).join(' и ').replace(/^ты/, 'Ты');
const face = (x: StItem, m: StMark) => m.to ?? (x.who.find((w) => w !== 'claude' && w !== 'ilgiz' && w !== 'karina') as RsTo | undefined);
const at = () => new URLSearchParams(location.search).get('st') || '';

export function HqStrategy({ openRoom }: { openRoom: (id: RsTo) => void }) {
  const [d, setD] = useState<StData | null>(null);
  const [here, setHere] = useState(false);
  const [err, setErr] = useState(false);
  const [rs, setRs] = useState<RashidState | null | undefined>(undefined);
  const [page, setPage] = useState(at);
  const [msg, setMsg] = useState<{ to?: RsTo; t: string } | null>(null);
  const cur = useRef<StData>({});
  const auto = useRef(false);

  const loadRs = () => rashidLoad(8).then((s) => { setRs(s); return s; }).catch(() => { setRs((o) => o ?? null); return null; });
  const load = () => { setErr(false); stLoad().then((r) => { cur.current = r.data; setD(r.data); setHere(r.here); }).catch(() => setErr(true)); };
  useEffect(() => { load(); void loadRs(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const f = () => setPage(at()); addEventListener('popstate', f); return () => removeEventListener('popstate', f); }, []);
  useEffect(() => { if (!msg) return undefined; const t = setTimeout(() => setMsg(null), 4500); return () => clearTimeout(t); }, [msg]);

  const go = (p: string) => {
    const u = new URL(location.href);
    if (p) u.searchParams.set('st', p); else u.searchParams.delete('st');
    history.pushState(null, '', u.toString()); setPage(p); window.scrollTo(0, 0);
  };
  /** Shown at once; when the base does not take it, the old value comes back and he is told. */
  const save = async (k: string, v: unknown) => {
    const old = cur.current[k];
    const set = (x: unknown) => { const n = { ...cur.current }; if (x == null) delete n[k]; else n[k] = x; cur.current = n; setD(n); };
    set(v);
    try { await stSave(k, v, here); return true; } catch { set(old); setMsg({ t: 'Не сохранилось. Проверь интернет и попробуй ещё раз.' }); return false; }
  };
  const mark = (id: string, p: Partial<StMark>) => {
    const m = Object.fromEntries(Object.entries({ ...stMark(cur.current, id), ...p }).filter(([, v]) => v !== undefined));
    return save(`i:${id}`, Object.keys(m).length ? m : null);
  };

  const team = rs?.tasks?.list ?? [];
  // what the work finished is ticked here by itself, and a ticked point leaves nothing on the lists of the assistants
  const syncing = useRef(false);
  useEffect(() => {
    if (!d || !rs?.tasks || here || syncing.current) return;
    syncing.current = true;
    void stSync(cur.current, rs.tasks.list).then(({ marks, closed }) => {
      if (Object.keys(marks).length) { cur.current = { ...cur.current, ...marks }; setD(cur.current); }
      if (closed) void loadRs();
    }).catch(() => { /* the next look tries again */ }).finally(() => { syncing.current = false; });
  }, [d, rs, here]); // eslint-disable-line react-hooks/exhaustive-deps
  const today = stToday();
  const tasks = (x: StItem) => stTasks(stMark(d ?? {}, x.id), team);
  const going = (x: StItem) => { const m = stMark(d ?? {}, x.id); return !m.off && !stDone(x, m) && tasks(x).length > 0; };
  const st = (x: StItem) => stState(x, stMark(d ?? {}, x.id), team, today);
  const toggle = (x: StItem) => {
    // 28.12: «Готово» was read as «do it»; before anybody worked on the point it asks
    const m0 = stMark(cur.current, x.id);
    if (!stDone(x, m0) && !m0.me && !stTasks(m0, team).length && !confirm(`Пункт ${x.id} уже сделан? «Готово» только закрывает пункт. Чтобы работа началась, нужна кнопка «Начать».`)) return;
    const m = stMark(cur.current, x.id);
    // a point done in the plan itself needs an explicit «not done»
    if (stDone(x, m)) return mark(x.id, { done: x.done || stFinished(x, { ...m, done: undefined }, team) ? null : undefined, ...(onlyHis(x) ? { me: undefined } : {}) });
    return mark(x.id, { done: today, off: undefined });
  };

  /** «Начать»: the point becomes tasks of everybody in it at once; `to` = one assistant he chose himself. */
  const [busy, setBusy] = useState('');
  const start = async (x: StItem, to?: RsTo) => {
    if (busy) return;
    const n = ST_ALL.filter((y) => y.id !== x.id && going(y)).length;
    if (n >= MAX_WORK && !confirm(`В работе уже ${n}. Мы договорились держать не больше ${MAX_WORK} сразу. Всё равно начать?`)) return;
    const first = stBefore(x, cur.current);
    if (first.length && !confirm(`Сначала нужны пункты: ${first.map((id) => `${id} ${stItem(id)!.t}`).join('; ')}. Сейчас можно только подготовиться. Всё равно начать?`)) return;
    if (!stDue(x, stMark(cur.current, x.id)) && x.when && !confirm(`Этот пункт запланирован ${x.when}. Всё равно начать сейчас?`)) return;
    setBusy(x.id);
    try {
      let ys: RsTask[];
      try { ys = await rsTasksStart(stParts(x, stMark(cur.current, x.id), to), 'strategy'); } catch { setMsg({ t: 'Не получилось начать. Проверь интернет и попробуй ещё раз.' }); return; }
      if (!await mark(x.id, { tk: ys[0].id, tks: ys.map((y) => y.id), to: ys[0].to, gave: now(), done: x.done ? null : undefined, off: undefined })) return;
      setMsg({ to: ys[0].code ? undefined : ys[0].to, t: `Пункт ${x.id} в работе: ${to ? RS_TO[to] : stGoes(x)}` });
      await loadRs();
      // the ones that answer by themselves begin now; when he closes the page, the server goes on (api/_links.js)
      rsTasksAnswer(ys.filter((y) => !y.code && !y.ans), () => void loadRs());
    } finally { setBusy(''); }
  };
  const back = async (x: StItem) => {
    const ys = stTasks(stMark(cur.current, x.id), team).filter(stOpen);
    if (ys.length) { try { await rsTasksPatch(Object.fromEntries(ys.map((y) => [y.id, { st: 'no' as const, by: 'ты остановил в «Стратегии»' }]))); } catch { setMsg({ t: 'Не получилось остановить. Попробуй ещё раз.' }); return; } }
    await mark(x.id, { tk: undefined, tks: undefined, to: undefined, gave: undefined });
    void loadRs();
  };

  const some = ST_ALL.some((x) => going(x) && tasks(x).some(stOpen));
  useEffect(() => { // somebody works: the lines move by themselves
    if (!some) return undefined;
    const t = setInterval(() => { if (!document.hidden) void loadRs(); }, 45000);
    return () => clearInterval(t);
  }, [some]); // eslint-disable-line react-hooks/exhaustive-deps

  const nums = stNums(rs ?? null, d ?? {}, today);
  const last = stLastMonth(today);
  const month = last ? (d?.[`m:${last}`] as StMonth | undefined) : undefined;
  /** Рашид's review: one task a month. */
  const review = async (ym: string) => {
    const x = stReviewTask(ym, cur.current, nums);
    try {
      const s = await rashidLoad(1);
      const y = s?.tasks?.list.find((z) => z.t === x.t) ?? (await rsTasksAdd([{ to: 'rashid', ...x }], 'strategy'))[0];
      if (!y) throw new Error('no task');
      await save(`m:${ym}`, { ...(cur.current[`m:${ym}`] as StMonth | undefined), tk: y.id, at: now() });
      if (!y.ans) await rsTaskRun(y.id);
      await loadRs();
    } catch { setMsg({ t: 'Не получилось попросить Рашида. Попробуй ещё раз.' }); }
  };
  // the first visit after a month ends asks Рашид by itself; his answer is kept with the month
  useEffect(() => {
    if (!d || !rs || here || !last || auto.current) return;
    if (!month) { auto.current = true; void review(last); }
  }, [d, rs, here, last]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!last || !month?.tk || month.ans) return;
    const y = team.find((z) => z.id === month.tk);
    if (y?.ans) void save(`m:${last}`, { ...month, ans: y.ans });
  }, [rs, d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (err) return <div className="hqx-body stg"><p className="hq-empty">Стратегия не загрузилась. <button type="button" className="link-btn" onClick={load}>Повторить</button></p></div>;
  if (!d) return <div className="hqx-body stg"><p className="tiny">Загружаю стратегию…</p></div>;

  const ready = (xs: StItem[]) => xs.filter((x) => stDone(x, stMark(d, x.id))).length;
  const live = (xs: StItem[]) => xs.filter((x) => !stMark(d, x.id).off);
  /** Nobody works on it yet and there is somebody to give it to. */
  const canStart = (x: StItem) => { const m = stMark(d, x.id); return !m.off && !stDone(x, m) && !!rs && !tasks(x).length && stParts(x, m).length > 0; };
  const row = (x: StItem) => <Row key={x.id} x={x} m={stMark(d, x.id)} s={st(x)} open={() => go(x.id)} toggle={() => void toggle(x)} start={canStart(x) ? () => void start(x) : undefined} busy={busy === x.id} />;
  const item = stItem(page);
  const dir = ST_DIRS.find((y) => String(y.n) === page);

  let body: ReactNode;
  if (item) {
    const m = stMark(d, item.id);
    body = <Point key={item.id} x={item} m={m} s={st(item)} first={stBefore(item, d)} tasks={tasks(item)} start={canStart(item) ? () => void start(item) : undefined} busy={busy === item.id} back={() => go(String(stDir(item.id).n))} mark={(p) => mark(item.id, p)} toggle={() => void toggle(item)} give={(to) => start(item, to)} take={() => back(item)} openRoom={openRoom} run={async (id) => { await rsTaskRun(id, true); await loadRs(); }} />;
  } else if (dir) {
    body = <><Head t={dir.t} s={`Направление ${dir.n} · готово ${ready(live(dir.items))} из ${live(dir.items).length}`} back={() => go('')} />
      <div className="stg-card"><p><b>Зачем.</b> {dir.why}</p></div>
      <div className="stg-list">{[...dir.items].sort((a, b) => Number(!!stMark(d, a.id).off) - Number(!!stMark(d, b.id).off) || Number(!!stDone(a, stMark(d, a.id))) - Number(!!stDone(b, stMark(d, b.id))) || stByDue(d)(a, b)).map(row)}</div></>;
  } else if (page === 'plan') {
    body = <><Head t="Весь план" s={`Пять этапов · готово ${ready(live(ST_ALL))} из ${live(ST_ALL).length}`} back={() => go('')} />
      <a className="link-btn stg-doc" href={ST_DOC} target="_blank" rel="noopener noreferrer">Открыть документ: почему так, источники, чего не делаем ↗</a>
      {ST_STAGES.map((g) => { const xs = ST_ALL.filter((x) => x.stage === g.n).sort(stByDue(d)); return (
        <section key={g.n} className="stg-stage"><h3>{g.n}. {g.t}<small>до {stDay(g.till)} · готово {ready(live(xs))} из {live(xs).length}</small></h3><p className="tiny">{g.s}</p><div className="stg-list">{xs.map(row)}</div></section>); })}</>;
  } else if (page === 'itog') {
    body = <Review ym={last} m={month} busyTask={!!month?.tk && !month.ans} rs={rs ?? null} d={d} back={() => go('')} ask={() => last && review(last)} open={go}
      drop={(id) => mark(id, { off: now() })} keep={(id) => last && month && save(`m:${last}`, { ...month, keep: [...(month.keep ?? []), id] })} />;
  } else {
    const g = stStage(today);
    const mine = ST_ALL.filter((x) => stAsks(x, stMark(d, x.id), today, team) || ['check', 'me'].includes(st(x))).sort(stByDue(d));
    const run = ST_ALL.filter(going).sort((a, b) => Number(tasks(b).some(stOpen)) - Number(tasks(a).some(stOpen)) || stByDue(d)(a, b));
    const next = ST_ALL.filter((x) => canStart(x) && stDue(x, stMark(d, x.id))).sort(stByDue(d)).slice(0, 5);
    body = <>
      <div className="stg-hd"><div><h2>Чтобы ИИ советовал Living Muslim</h2><small>Этап {g.n} из 5 · {g.t}, до {stDay(g.till)} · готово {ready(live(ST_ALL))} из {live(ST_ALL).length}</small></div><button type="button" className="stg-btn" onClick={() => go('plan')}>Весь план</button></div>
      {here && <p className="stg-warn">Отметки пока сохраняются только в этом браузере. После запуска strategy.sql они сами перейдут в базу и будут видны на всех устройствах.</p>}
      <div className="stg-nums">{nums.map((n) => <Num key={n.k} n={n} wait={rs === undefined && n.k !== 'links'} set={(v) => void save('n:links', { n: v, at: today })} />)}</div>
      <div className="stg-card stg-now"><h3>Сейчас в работе{run.length ? ` · ${run.length}` : ''}</h3>
        {!run.length && <p>{rs === undefined ? 'Загружаю…' : rs ? 'Пока ничего. Нажми «Начать» у любого пункта: он сразу станет заданием помощникам и Claude.' : 'Задания помощников не загрузились. Обнови страницу.'}</p>}
        {run.map((x) => <button key={x.id} type="button" className="stg-run" onClick={() => go(x.id)}><b>{x.id} {x.t}<Pill s={st(x)} /></b>{tasks(x).map((y) => <Who key={y.id} y={y} />)}</button>)}
      </div>
      <div className="stg-cols">
        <div className="stg-card stg-dirs"><h3>Шесть направлений</h3>
          {ST_DIRS.map((y) => { const xs = live(y.items), n = ready(xs); return (
            <button key={y.n} type="button" onClick={() => go(String(y.n))}><i>{y.n}</i><b>{y.t}</b><span className="stg-bar"><u style={{ width: `${xs.length ? Math.round((n / xs.length) * 100) : 0}%` }} /></span><em>{n} из {xs.length}</em><s>›</s></button>); })}
          <button type="button" className="stg-itog" onClick={() => go('itog')}><TeamFace id="rashid" size={28} /><b>Итог месяца</b><em>{last ? stMonthName(last) : 'первый 1 февраля'}</em><s>›</s></button>
        </div>
        <div className="stg-side">
          <Mine xs={mine} d={d} st={st} open={go} asks={(x) => stAsks(x, stMark(d, x.id), today, team)} />
          <div className="stg-card"><h3>Что начать дальше</h3>{!next.length && <p>Всё ближайшее уже в работе.</p>}{next.map((x) => { const f = face(x, stMark(d, x.id)); return (
            <div key={x.id} className="stg-t">{f ? <TeamFace id={f} size={24} /> : <i className="stg-cl">C</i>}<button type="button" className="stg-open" onClick={() => go(x.id)}>{x.t}<small>{who(x)} · {stWhen(x, stMark(d, x.id))}</small></button><Go x={x} tap={() => void start(x)} busy={busy === x.id} /></div>); })}</div>
        </div>
      </div></>;
  }
  return <div className="hqx-body stg">{body}{msg && <div className="my-toast" role="status">{msg.to && <TeamFace id={msg.to} size={30} />}{msg.t}</div>}</div>;
}

const Pill = ({ s }: { s: StSt }) => <em className={`stg-pill ${s}`}>{ST_PILL[s]}</em>;
const Head = ({ t, s, back }: { t: string; s: string; back: () => void }) => (
  <div className="stg-top"><button type="button" onClick={back} aria-label="Назад">‹</button><div><h2>{t}</h2><small>{s}</small></div></div>
);
const Box = ({ on, label, tap }: { on: boolean; label: string; tap: () => void }) => <button type="button" role="checkbox" aria-checked={on} aria-label={label} className="stg-x" onClick={tap}><i>{on ? '✓' : ''}</i></button>;

const Go = ({ x, tap, busy }: { x: StItem; tap: () => void; busy: boolean }) => <button type="button" className="stg-btn g stg-go" disabled={busy} aria-label={`Начать: ${x.t}`} onClick={tap}>{busy ? '…' : 'Начать'}</button>;
/** One line: who has it and where it is now. A code task stands on Хаким's list, but Claude does it. */
const Who = ({ y }: { y: RsTask }) => {
  const name = y.code ? 'Claude' : RS_TO[y.to], t = tkWhere(y).t.replace(/^[⏱✋]\s*/, '');
  return <span className="stg-who">{y.code ? <i className="stg-cl">C</i> : <TeamFace id={y.to} size={24} />}<small>{!t.includes(name) && <b>{name}: </b>}{t}</small></span>;
};

function Row({ x, m, s, open, toggle, start, busy }: { x: StItem; m: StMark; s: StSt; open: () => void; toggle: () => void; start?: () => void; busy: boolean }) {
  const f = face(x, m);
  const done = stDone(x, m);
  return (
    <div className={`stg-row ${s}`}>
      <Box on={!!done} label={`Готово: ${x.t}`} tap={toggle} />
      <button type="button" className="stg-open" onClick={open}><b>{x.id} {x.t}</b><span>{f && <TeamFace id={f} size={22} />}<small>{who(x)} · {done ? stDay(done) : stWhen(x, m)}</small>{!(start && s === 'next') && <Pill s={s} />}</span></button>
      {start && <Go x={x} tap={start} busy={busy} />}
    </div>
  );
}

function Num({ n, wait, set }: { n: StNum; wait: boolean; set: (v: number) => void }) {
  const [ed, setEd] = useState<string | null>(null);
  const ok = () => { const v = Number(ed); if (ed?.trim() && Number.isInteger(v) && v >= 0 && v < 1e6) set(v); setEd(null); };
  return (
    <div className="stg-card stg-num"><span>{n.t}</span>
      {ed !== null ? <input autoFocus inputMode="numeric" value={ed} aria-label={n.t} onChange={(e) => setEd(e.target.value)} onBlur={ok} onKeyDown={(e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') setEd(null); }} />
        : <b>{wait ? '…' : n.v ?? '–'}{n.edit && <button type="button" onClick={() => setEd(String(n.v ?? ''))}>изменить</button>}</b>}
      <small>{wait ? 'загружаю' : n.sub} · цель {n.goal}</small></div>
  );
}

function Mine({ xs, d, st, open, asks: ask }: { xs: StItem[]; d: StData; st: (x: StItem) => StSt; open: (id: string) => void; asks: (x: StItem) => boolean }) {
  const [all, setAll] = useState(false);
  return (
    <div className="stg-card you"><h3>Нужно от тебя</h3>
      {!xs.length && <p>Сейчас ничего.</p>}
      {(all ? xs : xs.slice(0, 3)).map((x) => {
        const asks = ask(x);
        return <div key={x.id} className="stg-t">{asks ? <i className="stg-cl">✋</i> : <TeamFace id={stMark(d, x.id).to ?? 'rashid'} size={24} />}
          <button type="button" className="stg-open" onClick={() => open(x.id)}>{asks ? x.me!.t : `${x.t}: ${st(x) === 'check' ? 'проверь, готово ли' : 'есть вопрос к тебе'}`}<small>{asks && x.me!.due && !stMark(d, x.id).due ? `с ${stDay(x.me!.due)}` : stWhen(x, stMark(d, x.id))}{asks ? ` · ${min(x.me!.min)}` : ''}</small></button></div>;
      })}
      {xs.length > 3 && <button type="button" className="link-btn" onClick={() => setAll(!all)}>{all ? 'Свернуть' : `Ещё ${xs.length - 3}`}</button>}
    </div>
  );
}

function Point({ x, m, s, first, tasks, start, busy: starting, back, mark, toggle, give, take, openRoom, run }: { x: StItem; m: StMark; s: StSt; first: string[]; tasks: RsTask[]; start?: () => void; busy: boolean; back: () => void; mark: (p: Partial<StMark>) => Promise<boolean>; toggle: () => void; give: (to: RsTo) => Promise<void>; take: () => Promise<void>; openRoom: (id: RsTo) => void; run: (id: string) => Promise<void> }) {
  const team = stTeam(x);
  const [to, setTo] = useState<RsTo>(team[0]);
  const [pick, setPick] = useState(false);
  const [busy, setBusy] = useState(false);
  const live = tasks.some(stOpen);
  const lead = stGoes(x);
  const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
  const low = (t: string) => t[0].toLowerCase() + t.slice(1).replace(/, (Claude|Сафир|Башир).*$/, '');
  const done = stDone(x, m);
  const act = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } finally { setBusy(false); } };
  const later = () => { const from = [stDue(x, m) ?? '', stToday()].sort()[1]; void mark({ due: new Date(Date.parse(from) + 7 * 86400000).toISOString().slice(0, 10) }); };
  return <>
    <Head t={`Пункт ${x.id}`} s={stDir(x.id).t} back={back} />
    <div className="stg-point">
      <div className="stg-card"><h2>{x.t}</h2><p>{x.why}</p><span><Pill s={s} /></span></div>
      <div className="stg-card"><h3>Готово, когда</h3><p>{x.ready}</p></div>
      {x.draft && <div className="stg-card"><h3>Черновик</h3><p className="stg-draft">{x.draft}</p><p className="tiny">Нравится: нажми «Утверждаю». Хочешь иначе: напиши свой вариант в «Заметку».</p></div>}
      {x.me && !done && (!m.me && x.me.prep && (live || !tasks.length)
        ? <div className="stg-card"><h3>Твой шаг будет позже</h3><p>{live ? `Сейчас работает ${lead}. Когда всё будет готово, здесь появится твой шаг: ${low(x.me.t)}.` : `Сначала нажми «Начать»: ${lead} всё подготовит. Потом здесь появится твой шаг: ${low(x.me.t)}.`}</p></div>
        : <div className="stg-card you"><h3>Нужно от тебя</h3><p>{m.me || !x.me.prep ? x.me.t : cap(low(x.me.t))}.{x.me.prep && !m.me ? ' Всё для этого уже подготовлено, смотри «Открыть задачу» ниже.' : ''}{x.me.say ? ' Напиши или наговори ответ в «Заметку» внизу.' : ''}</p>{m.me ? <p className="tiny">✓ Отмечено {stDay(m.me)} <button type="button" className="link-btn" onClick={() => void mark({ me: undefined })}>вернуть</button></p>
          : <><button type="button" className="stg-btn g" disabled={x.me.say && !m.note} onClick={() => void mark(his(x))}>{x.me.ok}</button>{!x.draft && <p className="tiny">{x.me.say && !m.note ? 'Кнопка включится, когда в «Заметке» будет ответ.' : 'Это только отметка, что ты уже сделал. Работу она не запускает.'}</p>}</>}</div>)}
      {first.length > 0 && !done && <p className="tiny">Сначала нужны пункты: {first.map((id) => `${id} ${stItem(id)!.t}`).join('; ')}.</p>}
      <div className="stg-two">
        <label className="stg-card"><h3>Срок</h3><p>{stWhen(x, m) || 'готово'}</p><input type="date" value={stDue(x, m) ?? ''} onChange={(e) => { if (e.target.value) void mark({ due: e.target.value }); }} aria-label="Изменить срок" /></label>
        <div className="stg-card"><h3>Этап</h3><p>{x.stage}. {ST_STAGES[x.stage - 1].t}</p></div>
      </div>
      {start && <><button type="button" className="stg-btn g big" disabled={starting} onClick={start}>{starting ? 'Отправляю…' : 'Начать'}</button><p className="tiny">Сразу станет заданием: {stGoes(x)}.{x.me && !x.me.prep && !m.me ? ' Твоя часть останется в «Нужно от тебя».' : ''}</p></>}
      {tasks.map((y) => <div key={y.id} className="stg-card"><h3>{y.code ? 'Claude' : RS_TO[y.to]}</h3><p className="stg-o">{y.code ? <i className="stg-cl">C</i> : <TeamFace id={y.to} size={30} />}{tkWhere(y).t}</p>{!y.code && <TaskAnswer x={y} />}
        <div className="stg-two">{tkReady(y) && tkPrevUrl(y) && <a className="stg-btn g" href={tkPrevUrl(y)} target="_blank" rel="noopener noreferrer">Тестовая ссылка</a>}<button type="button" className="stg-btn" onClick={() => openRoom(y.to)}>{tkReady(y) ? 'Выложить' : 'Открыть задачу'}</button>
          {!y.code && y.ans && !y.hakim && rsAnswerable(y) && <button type="button" className="stg-btn" disabled={busy} onClick={() => void act(() => run(y.id))}>{busy ? 'Отвечает…' : 'Спросить ещё раз'}</button>}</div></div>)}
      {tasks.length > 0 && <button type="button" className="link-btn" disabled={busy} onClick={() => { if (!live || confirm('Остановить работу над пунктом? Задания снимутся.')) void act(take); }}>{live ? 'Остановить' : 'Начать заново'}</button>}
      {start && !pick && <button type="button" className="link-btn" onClick={() => setPick(true)}>Отдать другому помощнику</button>}
      {start && pick && <div className="stg-card"><h3>Кому отдать</h3><div className="stg-team">{team.map((id) => <button key={id} type="button" aria-pressed={to === id} onClick={() => setTo(id)}><TeamFace id={id} size={40} />{RS_TO[id]}</button>)}</div>
        <button type="button" className="stg-btn" disabled={starting} onClick={() => void act(() => give(to))}>Отдать: {RS_TO[to]}</button></div>}
      {m.off ? <button type="button" className="stg-btn big" onClick={() => void mark({ off: undefined })}>Вернуть в план</button>
        : <div className="stg-two">{!done && <button type="button" className="stg-btn" onClick={later}>Отложить на неделю</button>}<button type="button" className="stg-btn" onClick={toggle}>{done ? 'Вернуть в работу' : 'Готово'}</button></div>}
      <Note v={m.note ?? ''} save={(v) => mark({ note: v || undefined })} />
      {!m.off && !done && <button type="button" className="link-btn" onClick={() => { if (confirm('Убрать пункт из плана? Его можно будет вернуть.')) void mark({ off: now() }); }}>Убрать из плана</button>}
    </div></>;
}

/** Write or dictate; saved when he leaves the field, stops the microphone or goes away from the screen. */
function Note({ v, save }: { v: string; save: (v: string) => Promise<boolean> }) {
  const [t, setT] = useState(v);
  const [rec, setRec] = useState<Listening | null>(null);
  const [st, setSt] = useState('');
  const txt = useRef(v), kept = useRef(v), mic = useRef<Listening | null>(null), sv = useRef(save);
  sv.current = save;
  const set = (s: string) => { txt.current = s; setT(s); setSt(''); };
  const keep = async () => { const s = txt.current.trim(); if (s === kept.current) return; const was = kept.current; kept.current = s; if (await sv.current(s)) setSt('Сохранено'); else kept.current = was; };
  useEffect(() => () => { mic.current?.stop(); void keep(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const talk = () => {
    if (rec) { rec.stop(); return; }
    const base = t ? `${t.trimEnd()} ` : '';
    const l = listen('ru-RU', (s) => set((base + s).slice(0, 8000)), (s, e) => { mic.current = null; setRec(null); if (e) setSt('Нет доступа к микрофону.'); else { set((base + s).trim().slice(0, 8000)); void keep(); } });
    mic.current = l; setRec(l);
  };
  return (
    <div className="stg-card"><h3>Заметка</h3>
      <textarea rows={4} maxLength={8000} value={t} placeholder={rec ? 'Слушаю… говори' : 'Написать или наговорить…'} aria-label="Заметка" onChange={(e) => set(e.target.value)} onBlur={() => { if (!rec) void keep(); }} />
      <div className="stg-o">{sttAvailable() && <button type="button" className="stg-btn" onClick={talk}>{rec ? '■ Стоп' : 'Наговорить'}</button>}<small>{st}</small></div></div>
  );
}

function Review({ ym, m, busyTask, rs, d, back, ask, open, drop, keep }: { ym: string | null; m?: StMonth; busyTask: boolean; rs: RashidState | null; d: StData; back: () => void; ask: () => unknown; open: (p: string) => void; drop: (id: string) => unknown; keep: (id: string) => unknown }) {
  const r = m?.ans ? stParse(m.ans) : null;
  const miss = stMissing(rs);
  const next = ST_ALL.filter((x) => { const k = stMark(d, x.id); return !k.off && !stDone(x, k) && stDue(x, k); }).sort(stByDue(d)).slice(0, MAX_WORK);
  const ids = (r?.dropIds ?? []).filter((id) => !m?.keep?.includes(id) && !stMark(d, id).off && !stDone(stItem(id)!, stMark(d, id)));
  return <>
    <Head t={ym ? `Итог: ${stMonthName(ym)}` : 'Итог месяца'} s={ym ? 'Рашид разобрал месяц по своим числам' : 'Первый итог 1 февраля, данных ещё нет'} back={back} />
    <div className="stg-point">
      <div className="stg-card"><p className="stg-o"><TeamFace id="rashid" size={36} /><b>Рашид</b></p>
        <p>{r ? r.sum : ym ? (busyTask ? 'Рашид готовит итог. Обычно это пара минут.' : 'Итога ещё нет.') : 'Здесь будет короткий вывод простыми словами: где нас начали называть, откуда пришли люди и чего не хватило.'}</p>
        {ym && !r && <button type="button" className="stg-btn" onClick={() => void ask()}>{busyTask ? 'Попросить ещё раз' : 'Попросить Рашида'}</button>}</div>
      <div className="stg-card"><h3>Что сработало</h3><p>{r ? r.good || 'Рашид ничего не выделил.' : 'Пункты, после которых числа выросли.'}</p></div>
      <div className="stg-card"><h3>Что убираем</h3><p>{r ? r.drop || 'Нечего.' : 'Пункты, которые не дали пользы. Убираем только с твоего согласия.'}</p>
        {ids.map((id) => <div key={id} className="stg-drop"><b>{id} {stItem(id)!.t}</b><div className="stg-two"><button type="button" className="stg-btn g" onClick={() => void drop(id)}>Согласен</button><button type="button" className="stg-btn" onClick={() => void keep(id)}>Оставить</button></div></div>)}</div>
      <div className="stg-card"><h3>Пять вопросов, где нас нет</h3>{miss.length ? <><p className="tiny">Последняя проверка Рашида, {stDay(rs!.geo[0].v.at.slice(0, 10))}</p>{miss.map((q) => <p key={q.q} className="stg-q"><b>{q.q}</b><small>Назвали: {q.brands.slice(0, 4).join(', ')}{q.hosts.length ? `. Откуда: ${q.hosts.slice(0, 3).join(', ')}` : ''}</small></p>)}</> : <p>Появятся после ближайшей проверки Рашида.</p>}</div>
      <div className="stg-card"><h3>{ym ? 'План на следующий месяц' : 'Что дальше по плану'}</h3>{r?.next && <p>{r.next}</p>}{next.map((x) => <button key={x.id} type="button" className="stg-t" onClick={() => open(x.id)}><span>{x.id} {x.t}<small>{who(x)} · {stWhen(x, stMark(d, x.id))}</small></span></button>)}<p className="tiny">Не больше пяти пунктов одновременно.</p></div>
    </div></>;
}
